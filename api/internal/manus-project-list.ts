import type { IncomingMessage, ServerResponse } from "node:http";
import { timingSafeEqual } from "node:crypto";

type Req = IncomingMessage & { url?: string };

function reply(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(body));
}

export default async function manusProjectList(req: Req, res: ServerResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return reply(res, 405, { error: "method_not_allowed" });
  }

  const accessToken = process.env.MANUS_LOOKUP_TOKEN ?? "";
  const authorization = req.headers.authorization;
  const supplied = typeof authorization === "string" && authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  const suppliedBytes = Buffer.from(supplied);
  const expectedBytes = Buffer.from(accessToken);
  if (!accessToken || suppliedBytes.length !== expectedBytes.length || !timingSafeEqual(suppliedBytes, expectedBytes)) {
    return reply(res, 404, { error: "not_found" });
  }

  const apiKey = process.env.MANUS_API_KEY;
  const apiBase = (process.env.MANUS_API_URL ?? "").replace(/\/+$/, "");
  if (!apiKey || !apiBase) return reply(res, 503, { error: "manus_credentials_missing" });

  try {
    const response = await fetch(apiBase + "/v2/project.list", {
      method: "GET",
      headers: { "x-manus-api-key": apiKey, Accept: "application/json" },
      signal: AbortSignal.timeout(12000),
    });
    const payload: any = await response.json().catch(() => ({}));
    if (!response.ok) return reply(res, response.status, { error: "manus_api_error", status: response.status });
    const raw = Array.isArray(payload.data) ? payload.data : Array.isArray(payload.projects) ? payload.projects : [];
    const projects = raw.map((item: any) => ({
      id: typeof item.id === "string" ? item.id : null,
      name: typeof item.name === "string" ? item.name : null,
    })).filter((item: any) => item.id);
    return reply(res, 200, { count: projects.length, projects });
  } catch {
    return reply(res, 502, { error: "manus_api_unreachable" });
  }
}
