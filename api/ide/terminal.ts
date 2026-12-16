import type { IncomingMessage, ServerResponse } from "node:http";
import { createHash } from "node:crypto";
import { parse as parseCookieHeader } from "cookie";
import { jwtVerify } from "jose";
import { Sandbox } from "@vercel/sandbox";
import { COOKIE_NAME } from "../../shared/const";

type Req = IncomingMessage & { body?: unknown };
const OWNER = "opeclax-sandbox";
const REPO = "Sanddesk-OS";
const BRANCH = "feat/unified-ecosystem-control-center";
const WORKDIR = "/vercel/sandbox/Sanddesk-OS";
function reply(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}
function fail(status: number, code: string, message: string): never {
  throw Object.assign(new Error(message), { status, code });
}
function parseBody(req: Req): any {
  if (req.body && typeof req.body === "object" && !Array.isArray(req.body)) return req.body;
  if (typeof req.body === "string") { try { return JSON.parse(req.body); } catch { return {}; } }
  return {};
}
async function requireSession(req: Req): Promise<string> {
  const secret = process.env.MANUS_JWT_SECRET;
  const projectId = process.env.MANUS_PROJECT_ID;
  if (!secret || !projectId) fail(503, "auth_not_configured", "Session authentication is not configured.");
  const cookieToken = parseCookieHeader(typeof req.headers.cookie === "string" ? req.headers.cookie : "")[COOKIE_NAME];
  const auth = req.headers.authorization;
  const bearer = typeof auth === "string" && auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const token = cookieToken || bearer;
  if (!token) fail(401, "unauthorized", "Sign in before using the terminal.");
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), { algorithms: ["HS256"] });
    if (typeof payload.openId !== "string" || !payload.openId || payload.appId !== projectId || typeof payload.name !== "string") throw new Error("Invalid session claims");
    return payload.openId;
  } catch { fail(401, "unauthorized", "The signed-in session is invalid or expired."); }
}
function sandboxName(openId: string) {
  const digest = createHash("sha256").update(openId).digest("hex").slice(0, 24);
  return "sanddesk-ide-" + digest;
}
export const config = { maxDuration: 60 };

export default async function terminalApi(req: Req, res: ServerResponse) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return reply(res, 405, { error: { code: "method_not_allowed" } }); }
  try {
    const openId = await requireSession(req);
    const body = parseBody(req);
    if (typeof body.command !== "string" || !body.command.trim() || body.command.length > 3000 || body.command.includes("\u0000")) {
      fail(400, "invalid_command", "Enter a command between 1 and 3000 characters.");
    }
    const sandbox = await Sandbox.getOrCreate({
      name: sandboxName(openId),
      source: {
        type: "git",
        url: "https://github.com/" + OWNER + "/" + REPO + ".git",
        depth: 1,
        revision: BRANCH,
      },
      resources: { vcpus: 1 },
      timeout: 10 * 60 * 1000,
      persistent: true,
      networkPolicy: "allow-all",
    });
    const result = await sandbox.runCommand({
      cmd: "timeout",
      args: ["45s", "bash", "-lc", body.command],
      cwd: WORKDIR,
    });
    const stdout = await result.stdout();
    const stderr = await result.stderr();
    return reply(res, 200, {
      sandbox: sandboxName(openId),
      branch: BRANCH,
      cwd: WORKDIR,
      exitCode: result.exitCode,
      stdout: stdout.slice(0, 24000),
      stderr: stderr.slice(0, 12000),
      truncated: stdout.length > 24000 || stderr.length > 12000,
    });
  } catch (error) {
    const status = typeof error === "object" && error !== null && "status" in error ? Number(error.status) : 500;
    const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "terminal_failed";
    const message = error instanceof Error ? error.message : "Sandbox terminal request failed.";
    console.error("[IDE Terminal]", code, message);
    return reply(res, status, { error: { code, message } });
  }
}
