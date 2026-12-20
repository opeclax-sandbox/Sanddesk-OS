import type { IndependentProject } from "./projectRegistry";

const API_ROOT = "https://api.github.com";
const API_HEADERS = {
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
};

export type CoordinatorBranch = {
  name: string;
  sha: string;
  protected: boolean;
};

export type CoordinatorCommit = {
  sha: string;
  shortSha: string;
  message: string;
  date: string | null;
  url: string;
};

export type CoordinatorPullRequest = {
  number: number;
  title: string;
  state: "open" | "closed";
  draft: boolean;
  updatedAt: string;
  head: string;
  base: string;
  url: string;
};

export type CoordinatorWorkflowRun = {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  branch: string;
  event: string;
  createdAt: string;
  url: string;
};

export type ProjectSnapshot = {
  projectId: string;
  repository: string;
  visibility: string | null;
  defaultBranch: string | null;
  archived: boolean | null;
  branches: CoordinatorBranch[];
  latestCommit: CoordinatorCommit | null;
  pullRequests: CoordinatorPullRequest[];
  workflowRuns: CoordinatorWorkflowRun[];
  checkedAt: string;
  errors: string[];
  rateLimitRemaining: number | null;
};

type GithubRepo = {
  visibility?: string;
  default_branch?: string;
  archived?: boolean;
};

type GithubBranch = {
  name: string;
  protected?: boolean;
  commit: { sha: string };
};

type GithubCommit = {
  sha: string;
  html_url: string;
  commit: {
    message: string;
    committer?: { date?: string };
    author?: { date?: string };
  };
};

type GithubPullRequest = {
  number: number;
  title: string;
  state: "open" | "closed";
  draft?: boolean;
  updated_at: string;
  head: { ref: string };
  base: { ref: string };
  html_url: string;
};

type GithubWorkflowRun = {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  head_branch: string;
  event: string;
  created_at: string;
  html_url: string;
};

class GithubReadError extends Error {
  status: number;
  remaining: number | null;

  constructor(message: string, status: number, remaining: number | null) {
    super(message);
    this.name = "GithubReadError";
    this.status = status;
    this.remaining = remaining;
  }
}

async function githubGet<T>(path: string): Promise<{ data: T; remaining: number | null }> {
  const response = await fetch(`${API_ROOT}${path}`, {
    method: "GET",
    headers: API_HEADERS,
    credentials: "omit",
    cache: "no-store",
  });
  const remainingHeader = response.headers.get("x-ratelimit-remaining");
  const remaining = remainingHeader === null ? null : Number(remainingHeader);
  if (!response.ok) {
    const detail = response.status === 403 && remaining === 0
      ? "GitHub unauthenticated API rate limit reached."
      : response.status === 404
        ? "Repository or resource is not publicly accessible."
        : `GitHub API returned HTTP ${response.status}.`;
    throw new GithubReadError(detail, response.status, remaining);
  }
  return { data: await response.json() as T, remaining };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unknown GitHub read error.";
}

export async function readProjectSnapshot(project: IndependentProject): Promise<ProjectSnapshot> {
  const root = `/repos/${encodeURIComponent(project.owner)}/${encodeURIComponent(project.repository)}`;
  const [repoResult, branchesResult, pullsResult, runsResult] = await Promise.allSettled([
    githubGet<GithubRepo>(root),
    githubGet<GithubBranch[]>(`${root}/branches?per_page=30`),
    githubGet<GithubPullRequest[]>(`${root}/pulls?state=all&sort=updated&direction=desc&per_page=20`),
    githubGet<{ workflow_runs: GithubWorkflowRun[] }>(`${root}/actions/runs?per_page=10`),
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
    if (result.status === "rejected") errors.push(`${label}: ${errorMessage(result.reason)}`);
  }

  const defaultBranch = repoData?.default_branch ?? null;
  const defaultHead = branches.find((item) => item.name === defaultBranch) ?? branches[0];
  let latestCommit: CoordinatorCommit | null = null;
  let commitRateRemaining: number | null = null;

  if (defaultHead?.sha) {
    try {
      const result = await githubGet<GithubCommit>(`${root}/commits/${encodeURIComponent(defaultHead.sha)}`);
      commitRateRemaining = result.remaining;
      latestCommit = {
        sha: result.data.sha,
        shortSha: result.data.sha.slice(0, 7),
        message: result.data.commit.message.split("\n")[0],
        date: result.data.commit.committer?.date ?? result.data.commit.author?.date ?? null,
        url: result.data.html_url,
      };
    } catch (error) {
      errors.push(`Latest commit: ${errorMessage(error)}`);
    }
  } else if (branchesResult.status === "fulfilled") {
    errors.push("Latest commit: no branch head was returned by GitHub.");
  }

  const remainingValues = [
    repoResult, branchesResult, pullsResult, runsResult,
  ].flatMap((result) => result.status === "fulfilled" && result.value.remaining !== null ? [result.value.remaining] : []);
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

export async function readAllProjectSnapshots(
  projects: readonly IndependentProject[],
  onProgress?: (completed: number, total: number) => void,
): Promise<ProjectSnapshot[]> {
  const results: ProjectSnapshot[] = new Array(projects.length);
  let nextIndex = 0;
  let completed = 0;
  const worker = async () => {
    while (nextIndex < projects.length) {
      const index = nextIndex++;
      results[index] = await readProjectSnapshot(projects[index]);
      completed += 1;
      onProgress?.(completed, projects.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(2, projects.length) }, () => worker()));
  return results;
}
