import { afterEach, describe, expect, it, vi } from "vitest";

describe("Workflow Builder PostgreSQL adapter", () => {
  afterEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
  });

  it("requires WORKFLOW_DATABASE_URL and never falls back to DATABASE_URL", async () => {
    vi.stubEnv("WORKFLOW_DATABASE_URL", "");
    vi.stubEnv("DATABASE_URL", "mysql://must-not-be-used");

    const { getWorkflowDb } = await import("./workflow-db");
    expect(() => getWorkflowDb()).toThrow(
      "WORKFLOW_DATABASE_URL is required for Workflow Builder",
    );
  });

  it("requires an authenticated openId before returning the adapter", async () => {
    vi.stubEnv("WORKFLOW_DATABASE_URL", "postgresql://test.invalid/workflow");
    const { getWorkflowDbForUser } = await import("./workflow-db");

    expect(() => getWorkflowDbForUser(null)).toThrow(
      "Authentication required for Workflow Builder",
    );
    expect(() => getWorkflowDbForUser({ openId: "" })).toThrow(
      "Authentication required for Workflow Builder",
    );
  });

  it("returns the verified identity without accepting a client-supplied owner", async () => {
    vi.stubEnv("WORKFLOW_DATABASE_URL", "postgresql://test.invalid/workflow");
    const { getWorkflowDbForUser } = await import("./workflow-db");

    const result = getWorkflowDbForUser({ openId: "provider-user-123" });
    expect(result.userOpenId).toBe("provider-user-123");
    expect(result.db).toBeDefined();
  });
});
