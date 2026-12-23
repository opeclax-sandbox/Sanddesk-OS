import { afterEach, describe, expect, it, vi } from "vitest";
import { readGitHubProjectSnapshot } from "./githubCoordinator";
import type { IndependentProject } from "../client/src/data/projectRegistry";

const project: IndependentProject = {
  id: "sample", owner: "opeclax-sandbox", repository: "sample-repo",
  description: "Independent test repository.", category: "Web",
  repoUrl: "https://github.com/opeclax-sandbox/sample-repo",
};

function response(data: unknown, remaining = "4000") {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { "content-type": "application/json", "x-ratelimit-remaining": remaining },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("server-side read-only GitHub coordinator", () => {
  it("uses authenticated GET-only requests and maps repository status", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/repos/opeclax-sandbox/sample-repo")) return response({ visibility: "private", default_branch: "main", archived: false });
      if (url.endsWith("/branches?per_page=30")) return response([{ name: "main", protected: true, commit: { sha: "abc123456789" } }]);
      if (url.endsWith("/pulls?state=all&sort=updated&direction=desc&per_page=20")) return response([{ number: 7, title: "Read-only feature", state: "open", draft: true, updated_at: "2026-12-20T10:00:00Z", head: { ref: "feature/x" }, base: { ref: "main" }, html_url: "https://github.com/opeclax-sandbox/sample-repo/pull/7" }]);
      if (url.endsWith("/actions/runs?per_page=10")) return response({ workflow_runs: [{ id: 99, name: "CI", status: "completed", conclusion: "success", head_branch: "main", event: "push", created_at: "2026-12-20T10:00:00Z", html_url: "https://github.com/opeclax-sandbox/sample-repo/actions/runs/99" }] });
      if (url.endsWith("/commits/abc123456789")) return response({ sha: "abc123456789", html_url: "https://github.com/opeclax-sandbox/sample-repo/commit/abc123456789", commit: { message: "Initial commit\nMore details", committer: { date: "2026-12-20T09:00:00Z" } } });
      throw new Error("Unexpected request: " + url);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await readGitHubProjectSnapshot(project, "test-server-token");
    expect(result.visibility).toBe("private");
    expect(result.defaultBranch).toBe("main");
    expect(result.branches[0]).toMatchObject({ name: "main", protected: true });
    expect(result.latestCommit).toMatchObject({ shortSha: "abc1234", message: "Initial commit" });
    expect(result.pullRequests[0]).toMatchObject({ number: 7, state: "open", draft: true });
    expect(result.workflowRuns[0]).toMatchObject({ name: "CI", conclusion: "success" });
    expect(result.errors).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(5);
    for (const [, init] of fetchMock.mock.calls) {
      expect(init?.method).toBe("GET");
      expect(init?.headers).toMatchObject({ Authorization: "Bearer test-server-token" });
    }
  });

  it("reports inaccessible repositories as errors without claiming success", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("Not found", { status: 404 })));
    const result = await readGitHubProjectSnapshot(project, "test-server-token");
    expect(result.defaultBranch).toBeNull();
    expect(result.latestCommit).toBeNull();
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors.every((item) => item.includes("not found or token lacks read permission"))).toBe(true);
  });

  it("does not disclose or accept an absent server token", async () => {
    vi.stubEnv("GITHUB_TOKEN", "");
    await expect(readGitHubProjectSnapshot(project)).rejects.toThrow("GitHub server token is not configured");
  });
});
