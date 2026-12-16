import { defineConfig } from "drizzle-kit";

const connectionString = process.env.WORKFLOW_DATABASE_URL;
if (!connectionString) {
  throw new Error("WORKFLOW_DATABASE_URL is required for Workflow Builder migrations");
}

export default defineConfig({
  schema: "./drizzle/workflow-postgres/schema.ts",
  out: "./drizzle/workflow-postgres/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: connectionString,
  },
  strict: true,
  verbose: true,
});
