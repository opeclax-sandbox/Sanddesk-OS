import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/**
 * Workflow Builder's independent PostgreSQL schema.
 *
 * Identity is the authenticated provider's openId (text), not the numeric
 * MySQL users.id. No users table or cross-database foreign key is defined.
 * Keep this schema/config separate from the existing MySQL Drizzle setup.
 */
const workflowVisibility = pgEnum("workflow_visibility", ["private", "public"]);
const workflowExecutionStatus = pgEnum("workflow_execution_status", [
  "pending",
  "running",
  "success",
  "error",
  "cancelled",
]);
const workflowLogStatus = pgEnum("workflow_log_status", [
  "pending",
  "running",
  "success",
  "error",
]);

const instant = (name: string) =>
  timestamp(name, { precision: 3, withTimezone: true, mode: "date" });

export const workflows = pgTable(
  "workflows",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    userOpenId: text("user_open_id").notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    description: text("description"),
    nodes: jsonb("nodes").$type<unknown[]>().notNull(),
    edges: jsonb("edges").$type<unknown[]>().notNull(),
    visibility: workflowVisibility("visibility").default("private").notNull(),
    schemaVersion: integer("schema_version").default(1).notNull(),
    createdAt: instant("created_at").defaultNow().notNull(),
    updatedAt: instant("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    ownerUpdatedIdx: index("workflows_owner_updated_idx").on(
      table.userOpenId,
      table.updatedAt,
    ),
    visibilityIdx: index("workflows_visibility_idx").on(table.visibility),
  }),
);

export const integrations = pgTable(
  "integrations",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    userOpenId: text("user_open_id").notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    type: varchar("type", { length: 100 }).notNull(),
    configCiphertext: text("config_ciphertext").notNull(),
    isManaged: boolean("is_managed").default(false).notNull(),
    createdAt: instant("created_at").defaultNow().notNull(),
    updatedAt: instant("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    ownerIdx: index("integrations_owner_idx").on(table.userOpenId),
  }),
);

export const workflowExecutions = pgTable(
  "workflowExecutions",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    workflowId: varchar("workflowId", { length: 64 })
      .notNull()
      .references(() => workflows.id, { onDelete: "restrict", onUpdate: "cascade" }),
    userOpenId: text("user_open_id").notNull(),
    status: workflowExecutionStatus("status").default("pending").notNull(),
    input: jsonb("input").$type<unknown>(),
    output: jsonb("output").$type<unknown>(),
    error: text("error"),
    startedAt: instant("startedAt"),
    completedAt: instant("completedAt"),
    durationMs: integer("durationMs"),
    createdAt: instant("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    workflowCreatedIdx: index("workflowExecutions_workflow_created_idx").on(
      table.workflowId,
      table.createdAt,
    ),
    ownerCreatedIdx: index("workflowExecutions_owner_created_idx").on(
      table.userOpenId,
      table.createdAt,
    ),
    statusIdx: index("workflowExecutions_status_idx").on(table.status),
    durationNonNegative: check(
      "workflowExecutions_duration_nonnegative",
      sql`${table.durationMs} is null or ${table.durationMs} >= 0`,
    ),
  }),
);

export const workflowExecutionLogs = pgTable(
  "workflowExecutionLogs",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    executionId: varchar("executionId", { length: 64 })
      .notNull()
      .references(() => workflowExecutions.id, { onDelete: "cascade", onUpdate: "cascade" }),
    nodeId: varchar("nodeId", { length: 255 }),
    nodeName: varchar("nodeName", { length: 255 }),
    nodeType: varchar("nodeType", { length: 100 }),
    status: workflowLogStatus("status").default("pending").notNull(),
    input: jsonb("input").$type<unknown>(),
    output: jsonb("output").$type<unknown>(),
    error: text("error"),
    startedAt: instant("startedAt"),
    completedAt: instant("completedAt"),
    durationMs: integer("durationMs"),
    createdAt: instant("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    executionCreatedIdx: index("workflowExecutionLogs_execution_created_idx").on(
      table.executionId,
      table.createdAt,
    ),
    nodeIdx: index("workflowExecutionLogs_node_idx").on(table.nodeId),
    durationNonNegative: check(
      "workflowExecutionLogs_duration_nonnegative",
      sql`${table.durationMs} is null or ${table.durationMs} >= 0`,
    ),
  }),
);

export const workflowApiKeys = pgTable(
  "workflowApiKeys",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    workflowId: varchar("workflowId", { length: 64 })
      .notNull()
      .references(() => workflows.id, { onDelete: "cascade", onUpdate: "cascade" }),
    userOpenId: text("user_open_id").notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    keyHash: varchar("keyHash", { length: 255 }).notNull(),
    keyPrefix: varchar("keyPrefix", { length: 32 }).notNull(),
    createdAt: instant("createdAt").defaultNow().notNull(),
    lastUsedAt: instant("lastUsedAt"),
    expiresAt: instant("expiresAt"),
    revokedAt: instant("revokedAt"),
  },
  (table) => ({
    keyHashUnique: uniqueIndex("workflowApiKeys_keyHash_unique").on(table.keyHash),
    ownerIdx: index("workflowApiKeys_owner_idx").on(table.userOpenId),
  }),
);

export type Workflow = typeof workflows.$inferSelect;
export type InsertWorkflow = typeof workflows.$inferInsert;
export type Integration = typeof integrations.$inferSelect;
export type WorkflowExecution = typeof workflowExecutions.$inferSelect;
export type WorkflowExecutionLog = typeof workflowExecutionLogs.$inferSelect;
export type WorkflowApiKey = typeof workflowApiKeys.$inferSelect;
