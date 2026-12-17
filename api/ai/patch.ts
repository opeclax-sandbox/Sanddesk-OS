import type { IncomingMessage, ServerResponse } from "node:http";

type Req = IncomingMessage & { body?: unknown };
function reply(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}
function parseBody(req: Req): any {
  if (req.body && typeof req.body === "object" && !Array.isArray(req.body)) return req.body;
  if (typeof req.body === "string") { try { return JSON.parse(req.body); } catch { return {}; } }
  return {};
}

/**
 * No-key local Agent endpoint.
 * It intentionally does not fabricate AI-generated patches. Users can edit in
 * the browser editor, inspect the diff, and use the separately protected
 * GitHub apply endpoint when repository authorization is configured.
 */
export default async function proposePatch(req: Req, res: ServerResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return reply(res, 405, { error: { code: "method_not_allowed", message: "Use POST." } });
  }
  const body = parseBody(req);
  if (typeof body.prompt !== "string" || !body.prompt.trim() || body.prompt.length > 6000) {
    return reply(res, 400, { error: { code: "invalid_prompt", message: "Prompt must contain 1 to 6000 characters." } });
  }
  if (typeof body.baseSha !== "string" || !/^[a-f0-9]{40}$/.test(body.baseSha)) {
    return reply(res, 400, { error: { code: "invalid_base_sha", message: "Repository base SHA is required." } });
  }
  if (!Array.isArray(body.files) || body.files.length < 1 || body.files.length > 12) {
    return reply(res, 400, { error: { code: "invalid_context", message: "Load 1 to 12 repository files before using Agent mode." } });
  }
  let total = 0;
  for (const file of body.files) {
    if (!file || typeof file.path !== "string" || typeof file.content !== "string" || file.content.length > 100000) {
      return reply(res, 400, { error: { code: "invalid_context", message: "Repository context contains an invalid or oversized file." } });
    }
    total += Buffer.byteLength(file.content, "utf8");
  }
  if (total > 350000) {
    return reply(res, 400, { error: { code: "context_too_large", message: "Reduce the selected repository context to 350 KB." } });
  }
  return reply(res, 200, {
    summary: "No-key Agent mode is ready. Automatic patch generation requires an external model, so no files were changed. Use Copilot local review or edit the file directly; then inspect the diff before applying.",
    changes: [],
    baseSha: body.baseSha,
    provider: "local",
    capabilities: ["direct-editor-editing", "local-static-review"],
  });
}
