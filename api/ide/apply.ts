import type { IncomingMessage, ServerResponse } from "node:http";
import { parse as parseCookieHeader } from "cookie";
import { jwtVerify } from "jose";
import { COOKIE_NAME } from "../../shared/const";

type Req = IncomingMessage & { body?: unknown };
const OWNER = "opeclax-sandbox";
const REPO = "Sanddesk-OS";
const BRANCH = "feat/unified-ecosystem-control-center";
const API = "https://api.github.com";
type Change = { path: string; operation: "create" | "update" | "delete"; content?: string };
function reply(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status; res.setHeader("Content-Type", "application/json; charset=utf-8"); res.setHeader("Cache-Control", "no-store"); res.end(JSON.stringify(payload));
}
function fail(status: number, code: string, message: string): never { throw Object.assign(new Error(message), { status, code }); }
async function auth(req: Req) {
  const secret = process.env.MANUS_JWT_SECRET, projectId = process.env.MANUS_PROJECT_ID;
  if (!secret || !projectId) fail(503, "auth_not_configured", "Session authentication is not configured.");
  const cookieToken = parseCookieHeader(typeof req.headers.cookie === "string" ? req.headers.cookie : "")[COOKIE_NAME];
  const authHeader = req.headers.authorization;
  const bearer = typeof authHeader === "string" && authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const token = cookieToken || bearer;
  if (!token) fail(401, "unauthorized", "Sign in before applying changes.");
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), { algorithms: ["HS256"] });
    if (typeof payload.openId !== "string" || !payload.openId || payload.appId !== projectId || typeof payload.name !== "string") throw new Error("Invalid session claims");
  } catch { fail(401, "unauthorized", "The signed-in session is invalid or expired."); }
}
async function gh(path: string, init: RequestInit = {}) {
  const key = process.env.GITHUB_TOKEN;
  if (!key) fail(503, "github_not_configured", "Add GITHUB_TOKEN to the Vercel Preview environment.");
  const response = await fetch(API + path, { ...init, headers: { Accept: "application/vnd.github+json", Authorization: "Bearer " + key, "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json", ...init.headers } });
  const raw = await response.text(); let data: any = {}; try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw.slice(0, 400) }; }
  if (!response.ok) fail(response.status === 404 ? 404 : response.status === 409 || response.status === 422 ? 409 : 502, response.status === 409 || response.status === 422 ? "branch_conflict" : "github_request_failed", data.message || "GitHub API request failed.");
  return data;
}
function validPath(path: unknown): path is string {
  return typeof path === "string" && path.length > 0 && path.length <= 400 && !path.startsWith("/") && !path.includes("\\") &&
    !path.split("/").some(part => !part || part === "." || part === ".." || part === ".git" || part === ".env" || (part.startsWith(".env.") && part !== ".env.example") || part.toLowerCase() === "secrets") && !/\\.(pem|key|p12|pfx)$/i.test(path);
}
function parseBody(req: Req): any {
  if (req.body && typeof req.body === "object" && !Array.isArray(req.body)) return req.body;
  if (typeof req.body === "string") { try { return JSON.parse(req.body); } catch { return {}; } }
  return {};
}
export default async function applyChanges(req: Req, res: ServerResponse) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return reply(res, 405, { error: { code: "method_not_allowed" } }); }
  try {
    await auth(req);
    const body = parseBody(req);
    if (body.branch !== BRANCH) fail(400, "branch_not_allowed", "Changes are restricted to the active feature branch.");
    if (typeof body.baseSha !== "string" || !/^[a-f0-9]{40}$/.test(body.baseSha)) fail(400, "invalid_base_sha", "A repository base SHA is required.");
    if (!Array.isArray(body.changes) || body.changes.length < 1 || body.changes.length > 20) fail(400, "invalid_changes", "Provide between 1 and 20 reviewed file changes.");
    const changes: Change[] = body.changes;
    const seen = new Set<string>();
    for (const change of changes) {
      if (!validPath(change.path) || seen.has(change.path)) fail(400, "invalid_path", "A change contains an invalid or duplicate path.");
      seen.add(change.path);
      if (!["create", "update", "delete"].includes(change.operation)) fail(400, "invalid_operation", "Unsupported file operation.");
      if (change.operation !== "delete" && (typeof change.content !== "string" || Buffer.byteLength(change.content, "utf8") > 250000 || change.content.includes("\u0000"))) fail(400, "invalid_content", "Each text file must be smaller than 250 KB.");
    }
    const ref = await gh(`/repos/${OWNER}/${REPO}/git/ref/heads/${encodeURIComponent(BRANCH)}`);
    if (ref.object?.sha !== body.baseSha) fail(409, "stale_base", "The branch changed after the patch was generated. Reload files and generate the patch again.");
    const baseSha = ref.object.sha;
    const baseCommit = await gh(`/repos/${OWNER}/${REPO}/git/commits/${baseSha}`);
    const currentTree = await gh(`/repos/${OWNER}/${REPO}/git/trees/${baseCommit.tree.sha}?recursive=1`);
    if (currentTree.truncated) fail(502, "tree_truncated", "Could not verify the current file paths.");
    const existingPaths = new Set<string>((currentTree.tree ?? []).filter((entry: any) => entry.type === "blob").map((entry: any) => entry.path));
    for (const change of changes) {
      const exists = existingPaths.has(change.path);
      if (change.operation === "create" && exists) fail(409, "file_already_exists", "Cannot create a file that already exists: " + change.path);
      if ((change.operation === "update" || change.operation === "delete") && !exists) fail(409, "file_missing", "The target file no longer exists: " + change.path);
    }
    const tree: Array<Record<string, unknown>> = [];
    for (const change of changes) {
      if (change.operation === "delete") {
        tree.push({ path: change.path, mode: "100644", type: "blob", sha: null });
      } else {
        const blob = await gh(`/repos/${OWNER}/${REPO}/git/blobs`, { method: "POST", body: JSON.stringify({ content: change.content, encoding: "utf-8" }) });
        tree.push({ path: change.path, mode: "100644", type: "blob", sha: blob.sha });
      }
    }
    const nextTree = await gh(`/repos/${OWNER}/${REPO}/git/trees`, { method: "POST", body: JSON.stringify({ base_tree: baseCommit.tree.sha, tree }) });
    const message = typeof body.message === "string" ? body.message.trim().slice(0, 120) : "Apply reviewed Sanddesk AI patch";
    const commit = await gh(`/repos/${OWNER}/${REPO}/git/commits`, { method: "POST", body: JSON.stringify({ message: message || "Apply reviewed Sanddesk AI patch", tree: nextTree.sha, parents: [baseSha] }) });
    const updated = await gh(`/repos/${OWNER}/${REPO}/git/refs/heads/${encodeURIComponent(BRANCH)}`, { method: "PATCH", body: JSON.stringify({ sha: commit.sha, force: false }) });
    return reply(res, 200, { applied: true, repository: OWNER + "/" + REPO, branch: BRANCH, commit: commit.sha, url: commit.html_url, previous: baseSha, ref: updated.ref });
  } catch (error) {
    const status = typeof error === "object" && error !== null && "status" in error ? Number(error.status) : 500;
    const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "internal_error";
    const message = error instanceof Error ? error.message : "Unexpected apply error.";
    console.error("[IDE Apply]", code, message);
    return reply(res, status, { error: { code, message } });
  }
}
