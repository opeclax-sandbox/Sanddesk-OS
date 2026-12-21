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
