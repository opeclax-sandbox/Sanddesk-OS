import {
  boolean,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

/**
 * Core user table backing the existing Sanddesk-OS auth flow.
 * Keep IDs signed INT to preserve compatibility with users.id.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  passwordHash: varchar("passwordHash", { length: 255 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const workflows = mysqlTable(
  "workflows",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "restrict", onUpdate: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    description: text("description"),
    nodes: json("nodes").$type<unknown[]>().notNull(),
    edges: json("edges").$type<unknown[]>().notNull(),
    visibility: mysqlEnum("visibility", ["private", "public"]).default("private").notNull(),
    schemaVersion: int("schemaVersion").default(1).notNull(),
    createdAt: timestamp("createdAt", { fsp: 3 }).defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (table) => ({
    userUpdatedIdx: index("workflows_user_updated_idx").on(table.userId, table.updatedAt),
    visibilityIdx: index("workflows_visibility_idx").on(table.visibility),
  }),
);

export const integrations = mysqlTable(
  "integrations",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "restrict", onUpdate: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    type: varchar("type", { length: 100 }).notNull(),
    configCiphertext: text("configCiphertext").notNull(),
    isManaged: boolean("isManaged").default(false).notNull(),
    createdAt: timestamp("createdAt", { fsp: 3 }).defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (table) => ({
    userIdx: index("integrations_user_idx").on(table.userId),
  }),
);

export const workflowExecutions = mysqlTable(
  "workflowExecutions",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    workflowId: varchar("workflowId", { length: 64 })
      .notNull()
      .references(() => workflows.id, { onDelete: "restrict", onUpdate: "cascade" }),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "restrict", onUpdate: "cascade" }),
    status: mysqlEnum("status", ["pending", "running", "success", "error", "cancelled"])
      .default("pending")
      .notNull(),
    input: json("input").$type<unknown>(),
    output: json("output").$type<unknown>(),
    error: text("error"),
    startedAt: timestamp("startedAt", { fsp: 3 }),
    completedAt: timestamp("completedAt", { fsp: 3 }),
    durationMs: int("durationMs", { unsigned: true }),
    createdAt: timestamp("createdAt", { fsp: 3 }).defaultNow().notNull(),
  },
  (table) => ({
    workflowCreatedIdx: index("workflowExecutions_workflow_created_idx").on(table.workflowId, table.createdAt),
    userCreatedIdx: index("workflowExecutions_user_created_idx").on(table.userId, table.createdAt),
    statusIdx: index("workflowExecutions_status_idx").on(table.status),
  }),
);

export const workflowExecutionLogs = mysqlTable(
  "workflowExecutionLogs",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    executionId: varchar("executionId", { length: 64 })
      .notNull()
      .references(() => workflowExecutions.id, { onDelete: "cascade", onUpdate: "cascade" }),
    nodeId: varchar("nodeId", { length: 255 }),
    nodeName: varchar("nodeName", { length: 255 }),
    nodeType: varchar("nodeType", { length: 100 }),
    status: mysqlEnum("status", ["pending", "running", "success", "error"]).default("pending").notNull(),
    input: json("input").$type<unknown>(),
    output: json("output").$type<unknown>(),
    error: text("error"),
    startedAt: timestamp("startedAt", { fsp: 3 }),
    completedAt: timestamp("completedAt", { fsp: 3 }),
    durationMs: int("durationMs", { unsigned: true }),
    createdAt: timestamp("createdAt", { fsp: 3 }).defaultNow().notNull(),
  },
  (table) => ({
    executionCreatedIdx: index("workflowExecutionLogs_execution_created_idx").on(table.executionId, table.createdAt),
    nodeIdx: index("workflowExecutionLogs_node_idx").on(table.nodeId),
  }),
);

export const workflowApiKeys = mysqlTable(
  "workflowApiKeys",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    workflowId: varchar("workflowId", { length: 64 }).notNull().references(() => workflows.id, { onDelete: "cascade", onUpdate: "cascade" }),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "restrict", onUpdate: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    keyHash: varchar("keyHash", { length: 255 }).notNull(),
    keyPrefix: varchar("keyPrefix", { length: 32 }).notNull(),
    createdAt: timestamp("createdAt", { fsp: 3 }).defaultNow().notNull(),
    lastUsedAt: timestamp("lastUsedAt", { fsp: 3 }),
    expiresAt: timestamp("expiresAt", { fsp: 3 }),
    revokedAt: timestamp("revokedAt", { fsp: 3 }),
  },
  (table) => ({
    keyHashUnique: uniqueIndex("workflowApiKeys_keyHash_unique").on(table.keyHash),
    userIdx: index("workflowApiKeys_user_idx").on(table.userId),
  }),
);


export const registrationRequests = mysqlTable(
  "registrationRequests",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    email: varchar("email", { length: 320 }).notNull(),
    passwordHash: varchar("passwordHash", { length: 255 }),
    status: mysqlEnum("status", ["pending", "approved", "rejected"]).default("pending").notNull(),
    expiresAt: timestamp("expiresAt", { fsp: 3 }).notNull(),
    decidedAt: timestamp("decidedAt", { fsp: 3 }),
    decidedBy: varchar("decidedBy", { length: 320 }),
    createdAt: timestamp("createdAt", { fsp: 3 }).defaultNow().notNull(),
  },
  (table) => ({
    emailStatusIdx: index("registrationRequests_email_status_idx").on(table.email, table.status),
    expiresIdx: index("registrationRequests_expires_idx").on(table.expiresAt),
  }),
);

export const registrationApprovalTokens = mysqlTable(
  "registrationApprovalTokens",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    requestId: varchar("requestId", { length: 64 }).notNull().references(() => registrationRequests.id, { onDelete: "cascade", onUpdate: "cascade" }),
    adminEmail: varchar("adminEmail", { length: 320 }).notNull(),
    tokenHash: varchar("tokenHash", { length: 64 }).notNull(),
    expiresAt: timestamp("expiresAt", { fsp: 3 }).notNull(),
    usedAt: timestamp("usedAt", { fsp: 3 }),
    createdAt: timestamp("createdAt", { fsp: 3 }).defaultNow().notNull(),
  },
  (table) => ({
    tokenHashUnique: uniqueIndex("registrationApprovalTokens_tokenHash_unique").on(table.tokenHash),
    requestAdminUnique: uniqueIndex("registrationApprovalTokens_request_admin_unique").on(table.requestId, table.adminEmail),
    requestIdx: index("registrationApprovalTokens_request_idx").on(table.requestId),
  }),
);


export const approvalTeamMembers = mysqlTable(
  "approvalTeamMembers",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    role: mysqlEnum("role", ["approver", "viewer"]).default("viewer").notNull(),
    active: boolean("active").default(true).notNull(),
    createdAt: timestamp("createdAt", { fsp: 3 }).defaultNow().notNull(),
  },
  (table) => ({
    userUnique: uniqueIndex("approvalTeamMembers_user_unique").on(table.userId),
    activeRoleIdx: index("approvalTeamMembers_active_role_idx").on(table.active, table.role),
  }),
);

export const approvalRequests = mysqlTable(
  "approvalRequests",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    title: varchar("title", { length: 180 }).notNull(),
    summary: text("summary").notNull(),
    kind: mysqlEnum("kind", ["code", "project_update", "data", "deployment", "publishing", "access", "sync", "configuration"]).notNull(),
    projectId: varchar("projectId", { length: 128 }).notNull(),
    repository: varchar("repository", { length: 255 }),
    environment: mysqlEnum("environment", ["preview", "production", "other"]).default("other").notNull(),
    targetUrl: varchar("targetUrl", { length: 2048 }),
    payload: json("payload").$type<Record<string, unknown>>(),
    status: mysqlEnum("status", ["pending", "approved", "rejected"]).default("pending").notNull(),
    requestedBy: int("requestedBy").notNull().references(() => users.id, { onDelete: "restrict", onUpdate: "cascade" }),
    decidedBy: int("decidedBy").references(() => users.id, { onDelete: "restrict", onUpdate: "cascade" }),
    decisionNote: text("decisionNote"),
    decidedAt: timestamp("decidedAt", { fsp: 3 }),
    createdAt: timestamp("createdAt", { fsp: 3 }).defaultNow().notNull(),
  },
  (table) => ({
    statusCreatedIdx: index("approvalRequests_status_created_idx").on(table.status, table.createdAt),
    projectIdx: index("approvalRequests_project_idx").on(table.projectId, table.createdAt),
    requesterIdx: index("approvalRequests_requester_idx").on(table.requestedBy),
  }),
);

export const approvalAuditEvents = mysqlTable(
  "approvalAuditEvents",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    actorId: int("actorId").notNull().references(() => users.id, { onDelete: "restrict", onUpdate: "cascade" }),
    requestId: varchar("requestId", { length: 64 }),
    action: varchar("action", { length: 64 }).notNull(),
    detail: json("detail").$type<Record<string, unknown>>(),
    createdAt: timestamp("createdAt", { fsp: 3 }).defaultNow().notNull(),
  },
  (table) => ({
    requestIdx: index("approvalAuditEvents_request_idx").on(table.requestId, table.createdAt),
    actorIdx: index("approvalAuditEvents_actor_idx").on(table.actorId, table.createdAt),
  }),
);

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Workflow = typeof workflows.$inferSelect;
export type InsertWorkflow = typeof workflows.$inferInsert;
export type Integration = typeof integrations.$inferSelect;
export type WorkflowExecution = typeof workflowExecutions.$inferSelect;
export type WorkflowExecutionLog = typeof workflowExecutionLogs.$inferSelect;
export type WorkflowApiKey = typeof workflowApiKeys.$inferSelect;
