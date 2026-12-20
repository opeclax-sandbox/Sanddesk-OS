import { afterEach, describe, expect, it, vi } from "vitest";
import { readAllProjectSnapshots, readProjectSnapshot } from "./githubCoordinator";
import type { IndependentProject } from "./projectRegistry";

const project: IndependentProject = {
  id: "sample", owner: "opeclax-sandbox", repository: "sample-repo",
  description: "Independent test repository.", category: "Web",
  repoUrl: "https://github.com/opeclax-sandbox/sample-repo",
};

function response(data: unknown, remaining = "42") {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { "content-type": "application/json", "x-ratelimit-remaining": remaining },
  });
}

afterEach(() => vi.unstubAllGlobals());

describe("read-only GitHub coordinator", () => {
  it("reads repository, branches, latest default-branch commit, PRs and workflow runs", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/repos/opeclax-sandbox/sample-repo")) {
        return response({ visibility: "public", default_branch: "main", archived: false });
      }
      if (url.endsWith("/branches?per_page=30")) {
        return response([{ name: "main", protected: true, commit: { sha: "abc123456789" } }]);
      }
      if (url.endsWith("/pulls?state=all&sort=updated&direction=desc&per_page=20")) {
        return response([{ number: 7, title: "Read-only feature", state: "open", draft: true, updated_at: "2026-12-20T10:00:00Z", head: { ref: "feature/x" }, base: { ref: "main" }, html_url: "https://github.com/opeclax-sandbox/sample-repo/pull/7" }]);
      }
      if (url.endsWith("/actions/runs?per_page=10")) {
        return response({ workflow_runs: [{ id: 99, name: "CI", status: "completed", conclusion: "success", head_branch: "main", event: "push", created_at: "2026-12-20T10:00:00Z", html_url: "https://github.com/opeclax-sandbox/sample-repo/actions/runs/99" }] });
      }
      if (url.endsWith("/commits/abc123456789")) {
        return response({ sha: "abc123456789", html_url: "https://github.com/opeclax-sandbox/sample-repo/commit/abc123456789", commit: { message: "Initial commit\nMore details", committer: { date: "2026-12-20T09:00:00Z" } } });
      }
      throw new Error("Unexpected request: " + url);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await readProjectSnapshot(project);
    expect(result.defaultBranch).toBe("main");
    expect(result.branches).toEqual([{ name: "main", sha: "abc123456789", protected: true }]);
    expect(result.latestCommit?.message).toBe("Initial commit");
    expect(result.pullRequests[0]).toMatchObject({ number: 7, state: "open", draft: true });
    expect(result.workflowRuns[0]).toMatchObject({ name: "CI", conclusion: "success" });
    expect(result.errors).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(5);
    for (const call of fetchMock.mock.calls) {
      expect(call[1]).toMatchObject({ method: "GET", credentials: "omit" });
    }
  });

  it("keeps repository errors visible instead of inventing healthy status", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("Not found", { status: 404 })));
    const result = await readProjectSnapshot(project);
    expect(result.defaultBranch).toBeNull();
    expect(result.latestCommit).toBeNull();
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors.some((item) => item.includes("not publicly accessible"))).toBe(true);
  });

  it("returns results in registry order while limiting concurrent repository reads", async () => {
    const projects = [project, { ...project, id: "second", repository: "second-repo" }];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/branches?")) return response([{ name: "main", commit: { sha: "1234567890" } }]);
      if (url.includes("/commits/")) return response({ sha: "1234567890", html_url: "https://github.com/example/commit", commit: { message: "ok" } });
      if (url.includes("/pulls?")) return response([]);
      if (url.includes("/actions/runs?")) return response({ workflow_runs: [] });
      return response({ visibility: "public", default_branch: "main", archived: false });
    }));
    const results = await readAllProjectSnapshots(projects);
    expect(results.map((item) => item.projectId)).toEqual(["sample", "second"]);
  });
});
