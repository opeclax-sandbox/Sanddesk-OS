-- Workflow Builder PostgreSQL schema.
-- Apply only with explicit approval to the dedicated WORKFLOW_DATABASE_URL.
-- This migration does not create or modify the existing Sanddesk/MySQL users table.
-- user_open_id is a provider identity string; no cross-database FK is possible.

CREATE TYPE "public"."workflow_visibility" AS ENUM ('private', 'public');
CREATE TYPE "public"."workflow_execution_status" AS ENUM ('pending', 'running', 'success', 'error', 'cancelled');
CREATE TYPE "public"."workflow_log_status" AS ENUM ('pending', 'running', 'success', 'error');

CREATE TABLE "workflows" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_open_id" text NOT NULL,
  "name" varchar(255) NOT NULL,
  "description" text,
  "nodes" jsonb NOT NULL,
  "edges" jsonb NOT NULL,
  "visibility" "workflow_visibility" DEFAULT 'private' NOT NULL,
  "schema_version" integer DEFAULT 1 NOT NULL,
  "created_at" timestamptz(3) DEFAULT now() NOT NULL,
  "updated_at" timestamptz(3) DEFAULT now() NOT NULL
);

CREATE TABLE "integrations" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "user_open_id" text NOT NULL,
  "name" varchar(255) NOT NULL,
  "type" varchar(100) NOT NULL,
  "config_ciphertext" text NOT NULL,
  "is_managed" boolean DEFAULT false NOT NULL,
  "created_at" timestamptz(3) DEFAULT now() NOT NULL,
  "updated_at" timestamptz(3) DEFAULT now() NOT NULL
);

CREATE TABLE "workflowExecutions" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "workflowId" varchar(64) NOT NULL,
  "user_open_id" text NOT NULL,
  "status" "workflow_execution_status" DEFAULT 'pending' NOT NULL,
  "input" jsonb,
  "output" jsonb,
  "error" text,
  "startedAt" timestamptz(3),
  "completedAt" timestamptz(3),
  "durationMs" integer,
  "createdAt" timestamptz(3) DEFAULT now() NOT NULL,
  CONSTRAINT "workflowExecutions_duration_nonnegative"
    CHECK ("durationMs" IS NULL OR "durationMs" >= 0)
);

CREATE TABLE "workflowExecutionLogs" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "executionId" varchar(64) NOT NULL,
  "nodeId" varchar(255),
  "nodeName" varchar(255),
  "nodeType" varchar(100),
  "status" "workflow_log_status" DEFAULT 'pending' NOT NULL,
  "input" jsonb,
  "output" jsonb,
  "error" text,
  "startedAt" timestamptz(3),
  "completedAt" timestamptz(3),
  "durationMs" integer,
  "createdAt" timestamptz(3) DEFAULT now() NOT NULL,
  CONSTRAINT "workflowExecutionLogs_duration_nonnegative"
    CHECK ("durationMs" IS NULL OR "durationMs" >= 0)
);

CREATE TABLE "workflowApiKeys" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "workflowId" varchar(64) NOT NULL,
  "user_open_id" text NOT NULL,
  "name" varchar(255) NOT NULL,
  "keyHash" varchar(255) NOT NULL,
  "keyPrefix" varchar(32) NOT NULL,
  "createdAt" timestamptz(3) DEFAULT now() NOT NULL,
  "lastUsedAt" timestamptz(3),
  "expiresAt" timestamptz(3),
  "revokedAt" timestamptz(3)
);

CREATE INDEX "workflows_owner_updated_idx" ON "workflows" ("user_open_id", "updated_at");
CREATE INDEX "workflows_visibility_idx" ON "workflows" ("visibility");
CREATE INDEX "integrations_owner_idx" ON "integrations" ("user_open_id");
CREATE INDEX "workflowExecutions_workflow_created_idx" ON "workflowExecutions" ("workflowId", "createdAt");
CREATE INDEX "workflowExecutions_owner_created_idx" ON "workflowExecutions" ("user_open_id", "createdAt");
CREATE INDEX "workflowExecutions_status_idx" ON "workflowExecutions" ("status");
CREATE INDEX "workflowExecutionLogs_execution_created_idx" ON "workflowExecutionLogs" ("executionId", "createdAt");
CREATE INDEX "workflowExecutionLogs_node_idx" ON "workflowExecutionLogs" ("nodeId");
CREATE UNIQUE INDEX "workflowApiKeys_keyHash_unique" ON "workflowApiKeys" ("keyHash");
CREATE INDEX "workflowApiKeys_owner_idx" ON "workflowApiKeys" ("user_open_id");

ALTER TABLE "workflowExecutions"
  ADD CONSTRAINT "workflowExecutions_workflowId_workflows_id_fk"
  FOREIGN KEY ("workflowId") REFERENCES "workflows"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "workflowExecutionLogs"
  ADD CONSTRAINT "workflowExecutionLogs_executionId_workflowExecutions_id_fk"
  FOREIGN KEY ("executionId") REFERENCES "workflowExecutions"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "workflowApiKeys"
  ADD CONSTRAINT "workflowApiKeys_workflowId_workflows_id_fk"
  FOREIGN KEY ("workflowId") REFERENCES "workflows"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
