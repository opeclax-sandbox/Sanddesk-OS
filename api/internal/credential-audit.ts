import type { IncomingMessage, ServerResponse } from "node:http";

type Req = IncomingMessage;

function reply(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(body));
}

export default async function credentialAudit(_req: Req, res: ServerResponse) {
  if (_req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return reply(res, 405, { error: "method_not_allowed" });
  }

  // This diagnostic is intentionally limited to the protected Preview deployment.
  if (process.env.VERCEL_ENV !== "preview" ||
      process.env.VERCEL_GIT_COMMIT_REF !== "feat/unified-ecosystem-control-center") {
    return reply(res, 404, { error: "not_found" });
  }

  const apiBase = (process.env.MANUS_API_URL ?? "").replace(/\/+$/, "");
  const apiKey = process.env.MANUS_API_KEY ?? "";
  const githubToken = process.env.GITHUB_TOKEN ?? "";
  const configuredProjectId = process.env.MANUS_PROJECT_ID ?? "";

  const [manusResult, githubUserResult, githubRepoResult] = await Promise.allSettled([
    apiBase && apiKey
      ? fetch(apiBase + "/v2/project.list", {
          headers: { "x-manus-api-key": apiKey, Accept: "application/json" },
          signal: AbortSignal.timeout(12000),
          cache: "no-store",
        })
      : Promise.reject(new Error("manus_not_configured")),
    githubToken
      ? fetch("https://api.github.com/user", {
          headers: {
            Accept: "application/vnd.github+json",
            Authorization: "Bearer " + githubToken,
            "X-GitHub-Api-Version": "2022-11-28",
          },
          signal: AbortSignal.timeout(12000),
          cache: "no-store",
        })
      : Promise.reject(new Error("github_not_configured")),
    githubToken
      ? fetch("https://api.github.com/repos/opeclax-sandbox/Sanddesk-OS", {
          headers: {
            Accept: "application/vnd.github+json",
            Authorization: "Bearer " + githubToken,
            "X-GitHub-Api-Version": "2022-11-28",
          },
          signal: AbortSignal.timeout(12000),
          cache: "no-store",
        })
      : Promise.reject(new Error("github_not_configured")),
  ]);

  let manus: Record<string, unknown> = {
    configured: Boolean(apiBase && apiKey),
    ok: false,
    projectCount: 0,
    projects: [],
    configuredProjectIdPresent: Boolean(configuredProjectId),
  };
  if (manusResult.status === "fulfilled") {
    const response = manusResult.value;
    manus = { ...manus, httpStatus: response.status };
    if (response.ok) {
      const payload: any = await response.json().catch(() => ({}));
      const raw = Array.isArray(payload.data) ? payload.data : Array.isArray(payload.projects) ? payload.projects : [];
      const projects = raw.map((item: any) => ({
        id: typeof item.id === "string" ? item.id : null,
        name: typeof item.name === "string" ? item.name : null,
      })).filter((item: any) => item.id);
      manus = {
        ...manus,
        ok: true,
        projectCount: projects.length,
        projects,
        configuredProjectIdMatches: configuredProjectId ? projects.some((item: any) => item.id === configuredProjectId) : false,
      };
    }
  } else {
    manus = { ...manus, error: apiBase && apiKey ? "request_failed" : "credentials_missing" };
  }

  let github: Record<string, unknown> = {
    configured: Boolean(githubToken),
    authenticated: false,
    repositoryAccess: false,
  };
  if (githubUserResult.status === "fulfilled") {
    const response = githubUserResult.value;
    github = { ...github, httpStatus: response.status };
    if (response.ok) {
      const user: any = await response.json().catch(() => ({}));
      github = { ...github, authenticated: true, login: typeof user.login === "string" ? user.login : null };
    }
  } else {
    github = { ...github, error: githubToken ? "request_failed" : "credential_missing" };
  }
  if (githubRepoResult.status === "fulfilled") {
    const response = githubRepoResult.value;
    github = { ...github, repositoryHttpStatus: response.status };
    if (response.ok) {
      const repo: any = await response.json().catch(() => ({}));
      github = {
        ...github,
        repositoryAccess: true,
        permissions: {
          pull: Boolean(repo.permissions?.pull),
          push: Boolean(repo.permissions?.push),
        },
      };
    }
  } else {
    github = { ...github, repositoryError: githubToken ? "request_failed" : "credential_missing" };
  }

  return reply(res, 200, { environment: "preview", branch: "feat/unified-ecosystem-control-center", manus, github });
}
