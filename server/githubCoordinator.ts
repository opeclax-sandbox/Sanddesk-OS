import { independentProjects, type IndependentProject } from "../client/src/data/projectRegistry";
import type { ProjectSnapshot } from "../shared/githubCoordinator";

const API_ROOT = "https://api.github.com";

type GithubRepo = { visibility?: string; default_branch?: string; archived?: boolean };
type GithubBranch = { name: string; protected?: boolean; commit: { sha: string } };
type GithubCommit = {
  sha: string; html_url: string;
  commit: { message: string; committer?: { date?: string }; author?: { date?: string } };
};
type GithubPullRequest = {
  number: number; title: string; state: "open" | "closed"; draft?: boolean;
  updated_at: string; head: { ref: string }; base: { ref: string }; html_url: string;
};
type GithubWorkflowRun = {
  id: number; name: string; status: string; conclusion: string | null;
  head_branch: string; event: string; created_at: string; html_url: string;
};

class GithubReadError extends Error {
  constructor(message: string) { super(message); this.name = "GithubReadError"; }
}

function getToken(): string {
  const value = process.env.GITHUB_TOKEN;
  if (!value) throw new GithubReadError("GitHub server token is not configured. Add GITHUB_TOKEN with read-only access to the registered repositories.");
  if (!/^[\x21-\x7E]+$/.test(value)) throw new GithubReadError("GitHub server token has an invalid format.");
  return value;
}

async function githubGet<T>(path: string, token: string): Promise<{ data: T; remaining: number | null }> {
  const response = await fetch(API_ROOT + path, {
    method: "GET",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: "Bearer " + token,
      "X-GitHub-Api-Version": "2022-11-28",
    },
    cache: "no-store",
  });
  const remainingHeader = response.headers.get("x-ratelimit-remaining");
  const remaining = remainingHeader === null ? null : Number(remainingHeader);
  if (!response.ok) {
    const detail = response.status === 404
      ? "Repository/resource not found or token lacks read permission."
      : response.status === 403 && remaining === 0
        ? "GitHub authenticated API rate limit reached."
        : `GitHub API returned HTTP ${response.status}.`;
    throw new GithubReadError(detail);
  }
  return { data: await response.json() as T, remaining };
}

function reason(error: unknown): string {
  return error instanceof Error ? error.message : "Unknown GitHub API read error.";
}

export async function readGitHubProjectSnapshot(project: IndependentProject, token = getToken()): Promise<ProjectSnapshot> {
  const root = `/repos/${encodeURIComponent(project.owner)}/${encodeURIComponent(project.repository)}`;
  const [repoResult, branchesResult, pullsResult, runsResult] = await Promise.allSettled([
    githubGet<GithubRepo>(root, token),
    githubGet<GithubBranch[]>(`${root}/branches?per_page=30`, token),
    githubGet<GithubPullRequest[]>(`${root}/pulls?state=all&sort=updated&direction=desc&per_page=20`, token),
    githubGet<{ workflow_runs: GithubWorkflowRun[] }>(`${root}/actions/runs?per_page=10`, token),
  ]);

  const errors: string[] = [];
  const repoData = repoResult.status === "fulfilled" ? repoResult.value.data : null;
  const branches = branchesResult.status === "fulfilled"
    ? branchesResult.value.data.map((item) => ({ name: item.name, sha: item.commit.sha, protected: Boolean(item.protected) }))
    : [];
  const pullRequests = pullsResult.status === "fulfilled"
    ? pullsResult.value.data.map((item) => ({
        number: item.number, title: item.title, state: item.state, draft: Boolean(item.draft),
        updatedAt: item.updated_at, head: item.head.ref, base: item.base.ref, url: item.html_url,
      }))
    : [];
  const workflowRuns = runsResult.status === "fulfilled"
    ? runsResult.value.data.workflow_runs.map((item) => ({
        id: item.id, name: item.name, status: item.status, conclusion: item.conclusion,
        branch: item.head_branch, event: item.event, createdAt: item.created_at, url: item.html_url,
      }))
    : [];

  for (const [label, result] of [
    ["Repository metadata", repoResult],
    ["Branches", branchesResult],
    ["Pull requests", pullsResult],
    ["GitHub Actions", runsResult],
  ] as const) {
    if (result.status === "rejected") errors.push(`${label}: ${reason(result.reason)}`);
  }

  const defaultBranch = repoData?.default_branch ?? null;
  const defaultHead = branches.find((item) => item.name === defaultBranch) ?? branches[0];
  let latestCommit: ProjectSnapshot["latestCommit"] = null;
  let commitRateRemaining: number | null = null;
  if (defaultHead?.sha) {
    try {
      const result = await githubGet<GithubCommit>(`${root}/commits/${encodeURIComponent(defaultHead.sha)}`, token);
      commitRateRemaining = result.remaining;
      latestCommit = {
        sha: result.data.sha,
        shortSha: result.data.sha.slice(0, 7),
        message: result.data.commit.message.split("\n")[0],
        date: result.data.commit.committer?.date ?? result.data.commit.author?.date ?? null,
        url: result.data.html_url,
      };
    } catch (error) {
      errors.push(`Latest commit: ${reason(error)}`);
    }
  } else if (branchesResult.status === "fulfilled") {
    errors.push("Latest commit: no branch head was returned by GitHub.");
  }

  const remainingValues = [repoResult, branchesResult, pullsResult, runsResult]
    .flatMap((result) => result.status === "fulfilled" && result.value.remaining !== null ? [result.value.remaining] : []);
  if (commitRateRemaining !== null) remainingValues.push(commitRateRemaining);

  return {
    projectId: project.id,
    repository: `${project.owner}/${project.repository}`,
    visibility: repoData?.visibility ?? null,
    defaultBranch,
    archived: repoData?.archived ?? null,
    branches,
    latestCommit,
    pullRequests,
    workflowRuns,
    checkedAt: new Date().toISOString(),
    errors,
    rateLimitRemaining: remainingValues.length ? Math.min(...remainingValues) : null,
  };
}

export async function readAllGitHubProjectSnapshots(): Promise<ProjectSnapshot[]> {
  const token = getToken();
  const results: ProjectSnapshot[] = new Array(independentProjects.length);
  let nextIndex = 0;
  const worker = async () => {
    while (nextIndex < independentProjects.length) {
      const index = nextIndex++;
      results[index] = await readGitHubProjectSnapshot(independentProjects[index], token);
    }
  };
  await Promise.all(Array.from({ length: Math.min(2, independentProjects.length) }, () => worker()));
  return results;
}
