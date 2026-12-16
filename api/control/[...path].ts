import type { IncomingMessage, ServerResponse } from "node:http";
type ApiRequest = IncomingMessage & { body?: unknown };
import { parse as parseCookieHeader } from "cookie";
import { randomUUID } from "node:crypto";
import { COOKIE_NAME } from "../../shared/const";
import { jwtVerify } from "jose";
import { isUuid, normalizeSlug } from "./validation";

type DbRow = Record<string, unknown>;
type SessionIdentity = { openId: string };

class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

function getRequestId(req: ApiRequest): string {
  const value = req.headers["x-request-id"];
  if (typeof value === "string" && /^[a-zA-Z0-9._:-]{1,128}$/.test(value)) return value;
  return randomUUID();
}

function getBody(req: ApiRequest): Record<string, unknown> {
  if (req.body && typeof req.body === "object" && !Array.isArray(req.body)) return req.body as Record<string, unknown>;
  if (typeof req.body === "string") {
    try {
      const parsed: unknown = JSON.parse(req.body);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch {
      throw new ApiError(400, "invalid_json", "Request body must be valid JSON.");
    }
  }
  return {};
}

async function requireIdentity(req: ApiRequest): Promise<SessionIdentity> {
  if (!process.env.MANUS_JWT_SECRET || !process.env.MANUS_PROJECT_ID) {
    throw new ApiError(503, "auth_not_configured", "Authentication is not configured for this Preview environment.");
  }
  const cookieHeader = typeof req.headers.cookie === "string" ? req.headers.cookie : "";
  const cookieToken = parseCookieHeader(cookieHeader)[COOKIE_NAME];
  const authorization = req.headers.authorization;
  const bearer = typeof authorization === "string" && authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : undefined;
  const token = cookieToken || bearer;
  if (!token) throw new ApiError(401, "unauthorized", "A valid signed-in session is required.");
  let payload: Record<string, unknown>;
  try {
    const verified = await jwtVerify(token, new TextEncoder().encode(process.env.MANUS_JWT_SECRET), {
      algorithms: ["HS256"],
    });
    payload = verified.payload as Record<string, unknown>;
  } catch {
    throw new ApiError(401, "unauthorized", "A valid signed-in session is required.");
  }
  if (
    typeof payload.openId !== "string" || !payload.openId ||
    typeof payload.appId !== "string" || payload.appId !== process.env.MANUS_PROJECT_ID ||
    typeof payload.name !== "string"
  ) {
    throw new ApiError(401, "unauthorized", "A valid signed-in session is required.");
  }
  return { openId: payload.openId };
}

function getDatabaseUrl(): string {
  const value = process.env.SANDBOX_DATABASE_URL;
  if (!value) throw new ApiError(503, "database_not_configured", "Sandbox database is not configured for this Preview.");
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new ApiError(503, "database_configuration_invalid", "Sandbox database configuration is invalid.");
  }
  if (!["postgres:", "postgresql:"].includes(parsed.protocol) || !parsed.hostname || !parsed.pathname || parsed.pathname === "/") {
    throw new ApiError(503, "database_configuration_invalid", "Sandbox database configuration is invalid.");
  }
  return value;
}

/**
 * Neon SQL-over-HTTP adapter. The connection string is sent only in the
 * server-to-server Neon-Connection-String header and is never returned/logged.
 * All user-controlled values are passed as PostgreSQL bind parameters.
 */
async function query<T extends DbRow = DbRow>(statement: string, params: unknown[] = []): Promise<T[]> {
  const connectionString = getDatabaseUrl();
  const connection = new URL(connectionString);
  const endpoint = "https://" + connection.hostname + "/sql";
  let response: globalThis.Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "Neon-Connection-String": connectionString,
        "Neon-Raw-Text-Output": "true",
        "Neon-Array-Mode": "true",
      },
      body: JSON.stringify({ query: statement, params }),
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
  } catch {
    throw new ApiError(503, "database_unavailable", "Sandbox database is temporarily unavailable.");
  }
  if (!response.ok) {
    let payload: { code?: unknown; message?: unknown } = {};
    try { payload = await response.json() as typeof payload; } catch { /* no response body */ }
    const code = typeof payload.code === "string" ? payload.code : "";
    if (code === "23505") throw new ApiError(409, "conflict", "A record with the same unique identifier already exists.");
    if (code === "23503") throw new ApiError(400, "invalid_reference", "The requested project reference is invalid.");
    throw new ApiError(503, "database_query_failed", "Sandbox database request failed.");
  }
  const result = await response.json() as {
    fields?: Array<{ name?: string }>;
    rows?: unknown[][];
  };
  const fields = Array.isArray(result.fields) ? result.fields : [];
  const rows = Array.isArray(result.rows) ? result.rows : [];
  return rows.map((row) => {
    const record: DbRow = {};
    fields.forEach((field, index) => {
      if (typeof field.name === "string") record[field.name] = row[index] ?? null;
    });
    return record as T;
  });
}

async function getProjectRole(projectId: string, openId: string): Promise<string | null> {
  const rows = await query<{ role: string }>(
    "SELECT role FROM public.project_memberships WHERE project_id = $1::uuid AND user_open_id = $2 LIMIT 1",
    [projectId, openId],
  );
  return typeof rows[0]?.role === "string" ? rows[0].role : null;
}

async function requireProjectRole(projectId: string, openId: string, allowed: string[]): Promise<string> {
  const role = await getProjectRole(projectId, openId);
  if (!role) throw new ApiError(404, "project_not_found", "Project was not found.");
  if (!allowed.includes(role)) throw new ApiError(403, "forbidden", "You do not have permission to perform this action.");
  return role;
}

function requiredString(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== "string") throw new ApiError(400, "invalid_input", field + " is required.");
  const normalized = value.trim();
  if (!normalized || normalized.length > maxLength) throw new ApiError(400, "invalid_input", field + " is invalid.");
  return normalized;
}

function optionalDescription(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || value.trim().length > 1000) {
    throw new ApiError(400, "invalid_input", "description must be at most 1000 characters.");
  }
  return value.trim() || null;
}

async function handle(req: ApiRequest, res: ServerResponse) {
  const url = new URL(req.url || "/", "https://sanddesk.invalid");
  const segments = url.pathname.replace(/^\/api\/control\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  const method = (req.method || "GET").toUpperCase();
  const requestId = getRequestId(req);
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Request-Id", requestId);

  if (segments.length === 1 && segments[0] === "health" && method === "GET") {
    await query("SELECT 1 AS ok");
    return json(res, 200, { ok: true });
  }

  const identity = await requireIdentity(req);

  if (segments.length === 1 && segments[0] === "projects" && method === "GET") {
    const projects = await query(
      "SELECT p.id, p.name, p.slug, p.description, p.status, p.created_at, p.updated_at, m.role " +
      "FROM public.projects p JOIN public.project_memberships m ON m.project_id = p.id " +
      "WHERE m.user_open_id = $1 ORDER BY p.updated_at DESC",
      [identity.openId],
    );
    return json(res, 200, { projects });
  }

  if (segments.length === 1 && segments[0] === "projects" && method === "POST") {
    const body = getBody(req);
    const name = requiredString(body.name, "name", 100);
    const slugInput = typeof body.slug === "string" && body.slug.trim() ? body.slug : name;
    const slug = normalizeSlug(slugInput);
    if (!slug || slug.length < 3 || slug.length > 64) {
      throw new ApiError(400, "invalid_slug", "slug must contain 3 to 64 lowercase letters, numbers, or hyphens.");
    }
    const description = optionalDescription(body.description);
    const metadata = JSON.stringify({ name, slug });
    const rows = await query(
      "WITH new_project AS (" +
      " INSERT INTO public.projects (name, slug, description, status) VALUES ($1, $2, $3, 'active') " +
      " RETURNING id, name, slug, description, status, created_at, updated_at" +
      "), new_owner AS (" +
      " INSERT INTO public.project_memberships (project_id, user_open_id, role, created_by) " +
      " SELECT id, $4, 'owner', $4 FROM new_project RETURNING project_id" +
      "), audit AS (" +
      " INSERT INTO public.audit_events (project_id, actor_id, action, resource_type, resource_id, metadata, request_id) " +
      " SELECT id, $4, 'project.created', 'project', id::text, $5::jsonb, $6 FROM new_project RETURNING id" +
      ") SELECT p.*, 'owner' AS role FROM new_project p JOIN new_owner m ON m.project_id = p.id",
      [name, slug, description, identity.openId, metadata, requestId],
    );
    return json(res, 201, { project: rows[0] });
  }

  if (segments.length >= 2 && segments[0] === "projects") {
    const projectId = segments[1];
    if (!isUuid(projectId)) throw new ApiError(400, "invalid_project_id", "project id must be a UUID.");

    if (segments.length === 2 && method === "GET") {
      await requireProjectRole(projectId, identity.openId, ["owner", "admin", "editor", "viewer"]);
      const rows = await query(
        "SELECT id, name, slug, description, status, created_at, updated_at FROM public.projects WHERE id = $1::uuid LIMIT 1",
        [projectId],
      );
      if (!rows[0]) throw new ApiError(404, "project_not_found", "Project was not found.");
      return json(res, 200, { project: rows[0] });
    }

    if (segments.length === 2 && method === "PATCH") {
      await requireProjectRole(projectId, identity.openId, ["owner", "admin"]);
      const body = getBody(req);
      const hasName = body.name !== undefined;
      const hasDescription = body.description !== undefined;
      const hasStatus = body.status !== undefined;
      if (!hasName && !hasDescription && !hasStatus) {
        throw new ApiError(400, "empty_update", "At least one project field must be provided.");
      }
      const name = hasName ? requiredString(body.name, "name", 100) : null;
      const description = hasDescription ? optionalDescription(body.description) : null;
      const status = hasStatus ? requiredString(body.status, "status", 16) : null;
      if (status !== null && !["active", "paused", "archived"].includes(status)) {
        throw new ApiError(400, "invalid_status", "status must be active, paused, or archived.");
      }
      const metadata = JSON.stringify({ name, description, status });
      const rows = await query(
        "WITH changed AS (" +
        " UPDATE public.projects SET " +
        " name = CASE WHEN $2::boolean THEN $3::text ELSE name END, " +
        " description = CASE WHEN $4::boolean THEN $5::text ELSE description END, " +
        " status = CASE WHEN $6::boolean THEN $7::text ELSE status END " +
        " WHERE id = $1::uuid RETURNING id, name, slug, description, status, created_at, updated_at" +
        "), audit AS (" +
        " INSERT INTO public.audit_events (project_id, actor_id, action, resource_type, resource_id, metadata, request_id) " +
        " SELECT id, $8, 'project.updated', 'project', id::text, $9::jsonb, $10 FROM changed RETURNING id" +
        ") SELECT * FROM changed",
        [projectId, hasName, name, hasDescription, description, hasStatus, status, identity.openId, metadata, requestId],
      );
      if (!rows[0]) throw new ApiError(404, "project_not_found", "Project was not found.");
      return json(res, 200, { project: rows[0] });
    }

    if (segments.length === 3 && segments[2] === "members" && method === "GET") {
      await requireProjectRole(projectId, identity.openId, ["owner", "admin", "editor", "viewer"]);
      const members = await query(
        "SELECT user_open_id, role, created_at FROM public.project_memberships WHERE project_id = $1::uuid ORDER BY created_at ASC",
        [projectId],
      );
      return json(res, 200, { members });
    }

    if (segments.length === 3 && segments[2] === "members" && method === "POST") {
      await requireProjectRole(projectId, identity.openId, ["owner", "admin"]);
      const body = getBody(req);
      const userOpenId = requiredString(body.userOpenId, "userOpenId", 128);
      const role = body.role === undefined ? "viewer" : requiredString(body.role, "role", 16);
      if (!["viewer", "editor"].includes(role)) {
        throw new ApiError(400, "invalid_role", "New members can be assigned viewer or editor. Owner/admin roles cannot be granted through this endpoint.");
      }
      const metadata = JSON.stringify({ role });
      const rows = await query(
        "WITH added AS (" +
        " INSERT INTO public.project_memberships (project_id, user_open_id, role, created_by) " +
        " VALUES ($1::uuid, $2, $3, $4) RETURNING user_open_id, role, created_at" +
        "), audit AS (" +
        " INSERT INTO public.audit_events (project_id, actor_id, action, resource_type, resource_id, metadata, request_id) " +
        " SELECT $1::uuid, $4, 'project.member_added', 'project_member', user_open_id, $5::jsonb, $6 FROM added RETURNING id" +
        ") SELECT * FROM added",
        [projectId, userOpenId, role, identity.openId, metadata, requestId],
      );
      if (!rows[0]) throw new ApiError(409, "member_exists", "This user is already a member of the project.");
      return json(res, 201, { member: rows[0] });
    }
  }

  throw new ApiError(404, "not_found", "API route was not found.");
}

export default async function controlApi(req: ApiRequest, res: ServerResponse) {
  try {
    await handle(req, res);
  } catch (error) {
    if (error instanceof ApiError) {
      return json(res, error.status, { error: { code: error.code, message: error.message } });
    }
    console.error("[Control API] Request failed:", error instanceof Error ? error.message : "unknown error");
    return json(res, 500, { error: { code: "internal_error", message: "An unexpected server error occurred." } });
  }
}
