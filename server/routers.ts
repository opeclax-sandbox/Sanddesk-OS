import { COOKIE_NAME } from "@shared/const";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, desc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { approvalAuditEvents, approvalRequests, approvalTeamMembers, users } from "../drizzle/schema";
import { getDb } from "./db";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { adminProcedure, publicProcedure, router } from "./_core/trpc";
import { readAllGitHubProjectSnapshots } from "./githubCoordinator";

export const appRouter = router({
    // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,

  approvalCenter: router({
    list: publicProcedure.use(async ({ ctx, next }) => {
      if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED" });
      if (ctx.user.role === "admin") return next({ ctx: { ...ctx, user: ctx.user, approvalRole: "owner" as const } });
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Approval database is unavailable." });
      const [membership] = await db.select({ role: approvalTeamMembers.role }).from(approvalTeamMembers)
        .where(and(eq(approvalTeamMembers.userId, ctx.user.id), eq(approvalTeamMembers.active, true))).limit(1);
      if (!membership) throw new TRPCError({ code: "FORBIDDEN", message: "You are not a member of the approval team." });
      return next({ ctx: { ...ctx, user: ctx.user, approvalRole: membership.role } });
    }).query(async () => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Approval database is unavailable." });
      return db.select().from(approvalRequests).orderBy(desc(approvalRequests.createdAt)).limit(100);
    }),
    create: publicProcedure.use(async ({ ctx, next }) => {
      if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED" });
      if (ctx.user.role === "admin") return next({ ctx: { ...ctx, approvalRole: "owner" as const } });
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Approval database is unavailable." });
      const [membership] = await db.select({ role: approvalTeamMembers.role }).from(approvalTeamMembers)
        .where(and(eq(approvalTeamMembers.userId, ctx.user.id), eq(approvalTeamMembers.active, true))).limit(1);
      if (!membership || membership.role !== "approver") throw new TRPCError({ code: "FORBIDDEN", message: "Only owners and approvers can submit approval requests." });
      return next({ ctx: { ...ctx, approvalRole: membership.role } });
    }).input(z.object({
      title: z.string().trim().min(3).max(180),
      summary: z.string().trim().min(3).max(5000),
      kind: z.enum(["code", "project_update", "data", "deployment", "publishing", "access", "sync", "configuration"]),
      projectId: z.string().trim().min(1).max(128),
      repository: z.string().trim().max(255).optional(),
      environment: z.enum(["preview", "production", "other"]).default("other"),
      targetUrl: z.string().url().max(2048).optional(),
      payload: z.record(z.string(), z.unknown()).optional(),
    })).mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Approval database is unavailable." });
      const id = randomUUID();
      await db.insert(approvalRequests).values({
        id, title: input.title, summary: input.summary, kind: input.kind, projectId: input.projectId,
        repository: input.repository ?? null, environment: input.environment, targetUrl: input.targetUrl ?? null,
        payload: input.payload ?? null, status: "pending", requestedBy: ctx.user.id,
      });
      await db.insert(approvalAuditEvents).values({
        id: randomUUID(), actorId: ctx.user.id, requestId: id, action: "request.created",
        detail: { kind: input.kind, projectId: input.projectId, environment: input.environment },
      });
      return { id, status: "pending" as const };
    }),
    decide: publicProcedure.use(async ({ ctx, next }) => {
      if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED" });
      if (ctx.user.role === "admin") return next({ ctx: { ...ctx, approvalRole: "owner" as const } });
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Approval database is unavailable." });
      const [membership] = await db.select({ role: approvalTeamMembers.role }).from(approvalTeamMembers)
        .where(and(eq(approvalTeamMembers.userId, ctx.user.id), eq(approvalTeamMembers.active, true))).limit(1);
      if (!membership || membership.role !== "approver") throw new TRPCError({ code: "FORBIDDEN", message: "Only owners and approvers can decide requests." });
      return next({ ctx: { ...ctx, approvalRole: membership.role } });
    }).input(z.object({ id: z.string().uuid(), decision: z.enum(["approved", "rejected"]), note: z.string().trim().max(3000).optional() }))
      .mutation(async ({ ctx, input }) => {
        const db = await getDb();
        if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Approval database is unavailable." });
        await db.transaction(async (tx) => {
          const [request] = await tx.select().from(approvalRequests).where(eq(approvalRequests.id, input.id)).for("update");
          if (!request) throw new TRPCError({ code: "NOT_FOUND", message: "Approval request not found." });
          if (request.status !== "pending") throw new TRPCError({ code: "CONFLICT", message: "This request has already been decided." });
          if (request.environment === "production" && ctx.user.role !== "admin") {
            throw new TRPCError({ code: "FORBIDDEN", message: "Production approval is reserved for the account owner." });
          }
          await tx.update(approvalRequests).set({
            status: input.decision, decidedBy: ctx.user.id, decisionNote: input.note ?? null, decidedAt: new Date(),
          }).where(eq(approvalRequests.id, input.id));
          await tx.insert(approvalAuditEvents).values({
            id: randomUUID(), actorId: ctx.user.id, requestId: input.id, action: "request." + input.decision,
            detail: { note: input.note ?? null, environment: request.environment },
          });
        });
        return { id: input.id, status: input.decision };
      }),
    members: adminProcedure.query(async () => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Approval database is unavailable." });
      return db.select({
        id: approvalTeamMembers.id, userId: approvalTeamMembers.userId, role: approvalTeamMembers.role,
        active: approvalTeamMembers.active, email: users.email, name: users.name,
      }).from(approvalTeamMembers).innerJoin(users, eq(approvalTeamMembers.userId, users.id)).orderBy(desc(approvalTeamMembers.createdAt));
    }),
    addMember: adminProcedure.input(z.object({
      email: z.string().email().max(320),
      role: z.enum(["approver", "viewer"]),
    })).mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Approval database is unavailable." });
      const [member] = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email.trim().toLowerCase())).limit(1);
      if (!member) throw new TRPCError({ code: "NOT_FOUND", message: "No registered Sanddesk account matches this email. The member must register first." });
      await db.insert(approvalTeamMembers).values({ id: randomUUID(), userId: member.id, role: input.role, active: true })
        .onDuplicateKeyUpdate({ set: { role: input.role, active: true } });
      await db.insert(approvalAuditEvents).values({
        id: randomUUID(), actorId: ctx.user.id, action: "team.member_added",
        detail: { userId: member.id, role: input.role },
      });
      return { success: true };
    }),
    removeMember: adminProcedure.input(z.object({ userId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Approval database is unavailable." });
      await db.update(approvalTeamMembers).set({ active: false }).where(eq(approvalTeamMembers.userId, input.userId));
      await db.insert(approvalAuditEvents).values({
        id: randomUUID(), actorId: ctx.user.id, action: "team.member_removed", detail: { userId: input.userId },
      });
      return { success: true };
    }),
    audit: adminProcedure.query(async () => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Approval database is unavailable." });
      return db.select().from(approvalAuditEvents).orderBy(desc(approvalAuditEvents.createdAt)).limit(200);
    }),
  }),
  githubCoordinator: router({
    // Read-only GitHub inventory. Requires an authenticated admin session.
    snapshotAll: adminProcedure.query(async () => readAllGitHubProjectSnapshots()),
  }),
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  // TODO: add feature routers here, e.g.
  // todo: router({
  //   list: protectedProcedure.query(({ ctx }) =>
  //     db.getUserTodos(ctx.user.id)
  //   ),
  // }),
});

export type AppRouter = typeof appRouter;
