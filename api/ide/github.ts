import type { IncomingMessage, ServerResponse } from "node:http";
import { parse as parseCookieHeader } from "cookie";
import { jwtVerify } from "jose";
import { COOKIE_NAME } from "../../shared/const";

type Req = IncomingMessage & { body?: unknown; query?: Record<string, string | string[] | undefined> };
const OWNER = "opeclax-sandbox";
const REPO = "Sanddesk-OS";
const BRANCH = "feat/unified-ecosystem-control-center";
const API = "https://api.github.com";

function reply(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}
function fail(status: number, code: string, message: string): never {
  throw Object.assign(new Error(message), { status, code });
}
async function requireSession(req: Req) {
  const secret = process.env.MANUS_JWT_SECRET;
  const projectId = process.env.MANUS_PROJECT_ID;
  if (!secret || !projectId) fail(503, "auth_not_configured", "Session authentication is not configured.");
  const cookieToken = parseCookieHeader(typeof req.headers.cookie === "string" ? req.headers.cookie : "")[COOKIE_NAME];
  const auth = req.headers.authorization;
  const bearer = typeof auth === "string" && auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const token = cookieToken || bearer;
  if (!token) fail(401, "unauthorized", "Sign in before accessing the repository.");
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), { algorithms: ["HS256"] });
    if (typeof payload.openId !== "string" || !payload.openId || payload.appId !== projectId || typeof payload.name !== "string") {
      throw new Error("Invalid session claims");
    }
  } catch {
    fail(401, "unauthorized", "The signed-in session is invalid or expired.");
  }
}
function token() {
  const value = process.env.GITHUB_TOKEN;
  if (!value) fail(503, "github_not_configured", "Add a fine-grained GitHub token to the Vercel Preview environment.");
  return value;
}
async function gh(path: string, init: RequestInit = {}) {
  const response = await fetch(API + path, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: "Bearer " + token(),
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      ...init.headers,
    },
  });
  const body = await response.text();
  let data: any = {};
  try { data = body ? JSON.parse(body) : {}; } catch { data = { message: body.slice(0, 500) }; }
  if (!response.ok) {
    const status = response.status === 404 ? 404 : response.status === 409 || response.status === 422 ? 409 : response.status === 401 || response.status === 403 ? 502 : 502;
    fail(status, status === 404 ? "github_not_found" : status === 409 ? "github_conflict" : "github_request_failed", data.message || "GitHub API request failed.");
  }
  return data;
}
function safePath(value: unknown): string {
  if (typeof value !== "string" || !value || value.length > 400 || value.startsWith("/") || value.includes("\\") ||
      value.split("/").some(part => !part || part === "." || part === "..") || value.split("/").some(part => part === ".git" || part === ".env" || (part.startsWith(".env.") && part !== ".env.example") || part.toLowerCase() === "secrets") || /\\.(pem|key|p12|pfx)$/i.test(value)) {
    fail(400, "invalid_path", "The requested repository path is invalid.");
  }
  return value;
}

export default async function githubExplorer(req: Req, res: ServerResponse) {
  try {
    await requireSession(req);
    if (req.method !== "GET") { res.setHeader("Allow", "GET"); return reply(res, 405, { error: { code: "method_not_allowed" } }); }
    const query = req.query ?? {};
    const action = typeof query.action === "string" ? query.action : "tree";
    if (action === "tree") {
      const ref = await gh(`/repos/${OWNER}/${REPO}/git/ref/heads/${encodeURIComponent(BRANCH)}`);
      const baseSha = ref.object?.sha;
      if (typeof baseSha !== "string") fail(502, "invalid_branch_ref", "GitHub did not return the active branch commit.");
      const data = await gh(`/repos/${OWNER}/${REPO}/git/trees/${baseSha}?recursive=1`);
      if (data.truncated) fail(502, "tree_truncated", "GitHub returned a truncated repository tree.");
      const files = (data.tree ?? []).filter((entry: any) => entry.type === "blob" && typeof entry.path === "string" && !entry.path.split("/").some((part: string) => part === ".git" || part === ".env" || (part.startsWith(".env.") && part !== ".env.example") || part.toLowerCase() === "secrets") && !/\\.(pem|key|p12|pfx)$/i.test(entry.path))
        .filter((entry: any) => !entry.path.endsWith(".lock") && (entry.size ?? 0) <= 250000)
        .map((entry: any) => ({ path: entry.path, sha: entry.sha, size: entry.size ?? 0 }));
      return reply(res, 200, { repository: OWNER + "/" + REPO, branch: BRANCH, baseSha, files, count: files.length });
    }
    if (action === "file") {
      const path = safePath(query.path);
      const data = await gh(`/repos/${OWNER}/${REPO}/contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(BRANCH)}`);
      if (Array.isArray(data) || data.type !== "file" || data.encoding !== "base64" || typeof data.content !== "string") {
        fail(415, "unsupported_file", "Only text files up to 250 KB can be opened in the editor.");
      }
      const content = Buffer.from(data.content.replace(/\n/g, ""), "base64").toString("utf8");
      if (Buffer.byteLength(content, "utf8") > 250000 || content.includes("\u0000")) fail(415, "unsupported_file", "This file is binary or exceeds the 250 KB editor limit.");
      return reply(res, 200, { path, sha: data.sha, content, branch: BRANCH });
    }
    return reply(res, 400, { error: { code: "invalid_action", message: "Use action=tree or action=file." } });
  } catch (error) {
    const status = typeof error === "object" && error !== null && "status" in error ? Number(error.status) : 500;
    const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "internal_error";
    const message = error instanceof Error ? error.message : "Unexpected repository error.";
    console.error("[IDE GitHub]", code, message);
    return reply(res, status, { error: { code, message } });
  }
}
