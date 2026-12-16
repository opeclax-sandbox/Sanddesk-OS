import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as workflowSchema from "../drizzle/workflow-postgres/schema";

export type WorkflowIdentity = {
  openId: string;
};

export type WorkflowDatabase = ReturnType<typeof createWorkflowDatabase>;

function createWorkflowDatabase(connectionString: string) {
  const sql = neon(connectionString);
  return drizzle(sql, { schema: workflowSchema });
}

let workflowDb: WorkflowDatabase | null = null;

/**
 * Lazily initializes the independent Workflow Builder PostgreSQL connection.
 * It deliberately does not read DATABASE_URL or reuse the MySQL pool.
 */
export function getWorkflowDb(): WorkflowDatabase {
  const connectionString = process.env.WORKFLOW_DATABASE_URL;
  if (!connectionString) {
    throw new Error("WORKFLOW_DATABASE_URL is required for Workflow Builder");
  }

  if (!workflowDb) {
    workflowDb = createWorkflowDatabase(connectionString);
  }

  return workflowDb;
}

/**
 * Use the already-authenticated Sanddesk request user as the source of openId.
 * Never accept an owner identity from request input.
 */
export function getWorkflowDbForUser(
  user: WorkflowIdentity | null | undefined,
): { db: WorkflowDatabase; userOpenId: string } {
  if (!user || typeof user.openId !== "string" || user.openId.length === 0) {
    throw new Error("Authentication required for Workflow Builder");
  }

  return {
    db: getWorkflowDb(),
    userOpenId: user.openId,
  };
}
