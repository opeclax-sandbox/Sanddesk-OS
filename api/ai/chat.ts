import type { IncomingMessage, ServerResponse } from "node:http";
import { parse as parseCookieHeader } from "cookie";
import { jwtVerify } from "jose";
import { COOKIE_NAME } from "../../shared/const";
import { invokeLLM } from "../../server/_core/llm";

type ApiRequest = IncomingMessage & { body?: unknown };
type ChatBody = { prompt?: unknown; code?: unknown; filePath?: unknown; mode?: unknown };

function json(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function parseBody(req: ApiRequest): ChatBody {
  if (req.body && typeof req.body === "object" && !Array.isArray(req.body)) return req.body as ChatBody;
  if (typeof req.body === "string") {
    try { return JSON.parse(req.body) as ChatBody; } catch { return {}; }
  }
  return {};
}

async function verifySession(req: ApiRequest) {
  const secret = process.env.MANUS_JWT_SECRET;
  const projectId = process.env.MANUS_PROJECT_ID;
  if (!secret || !projectId) throw Object.assign(new Error("Authentication is not configured."), { status: 503 });
  const cookieHeader = typeof req.headers.cookie === "string" ? req.headers.cookie : "";
  const cookieToken = parseCookieHeader(cookieHeader)[COOKIE_NAME];
  const authorization = req.headers.authorization;
  const bearer = typeof authorization === "string" && authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  const token = cookieToken || bearer;
  if (!token) throw Object.assign(new Error("A signed-in session is required."), { status: 401 });
  try {
    const verified = await jwtVerify(token, new TextEncoder().encode(secret), { algorithms: ["HS256"] });
    const payload = verified.payload;
    if (typeof payload.openId !== "string" || !payload.openId || payload.appId !== projectId || typeof payload.name !== "string") {
      throw new Error("Invalid session claims");
    }
  } catch {
    throw Object.assign(new Error("A valid signed-in session is required."), { status: 401 });
  }
}

export default async function aiChat(req: ApiRequest, res: ServerResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return json(res, 405, { error: { code: "method_not_allowed", message: "Use POST." } });
  }
  try {
    await verifySession(req);
    const body = parseBody(req);
    if (typeof body.prompt !== "string" || !body.prompt.trim() || body.prompt.length > 8000) {
      return json(res, 400, { error: { code: "invalid_prompt", message: "Prompt must contain 1 to 8000 characters." } });
    }
    if (body.code !== undefined && (typeof body.code !== "string" || body.code.length > 16000)) {
      return json(res, 400, { error: { code: "invalid_code_context", message: "Code context is too large." } });
    }
    if (body.mode !== "agent" && body.mode !== "copilot") {
      return json(res, 400, { error: { code: "invalid_mode", message: "Mode must be agent or copilot." } });
    }
    if (!process.env.MANUS_API_URL || !process.env.MANUS_API_KEY) {
      return json(res, 503, { error: { code: "ai_provider_not_configured", message: "Manus AI provider credentials are not configured for this Preview." } });
    }
    const system = body.mode === "agent"
      ? "You are Sanddesk AI Agent, a careful senior software engineer. Analyze the supplied repository context and request. Return a concise plan, risks, and when code changes are requested provide a unified diff in a fenced diff block. Never claim to have edited files, run commands, tests, or deployed anything. The user must review and apply changes."
      : "You are Sanddesk AI Copilot. Help explain, complete, refactor, and debug the selected code. Give focused suggestions and code snippets. Never claim to have changed files or executed code. When an interactive structured preview materially improves the answer, append one ```spec block at the end. The block is JSONL RFC 6902 patches, one JSON object per line, starting from {\"root\":\"\",\"elements\":{}}. Use add/replace/remove operations with JSON Pointer paths. Supported elements: Heading(props: title, optional icon related|edit|arrow-right); Stack(props: direction vertical|horizontal, gap xs|sm|md|lg, children); Button(props: text, optional icon and variant default|outline|ghost|link|secondary, on.press.action=submitQuery with params.query); Grid(props: columns 1|2|3|4, optional gap and responsive, children); Card(optional props.href); Text(props.text, optional tone default|muted and weight normal|semibold); Badge(props.text); Image(props.src HTTPS URL, optional sourceUrl/title/description/aspectRatio 1:1|16:9|4:3). All children are element IDs. Only submitQuery is an allowed action. Do not include HTML, scripts, event handlers, or other actions. The root must exist and every child ID must resolve. Omit the spec block when it adds no value.";
    const context = [
      typeof body.filePath === "string" ? "Active file: " + body.filePath.slice(0, 240) : "",
      typeof body.code === "string" && body.code ? "Selected editor content:\n" + body.code : "",
      "Request:\n" + body.prompt.trim(),
    ].filter(Boolean).join("\n\n");
    const result = await invokeLLM({ messages: [{ role: "system", content: system }, { role: "user", content: context }], maxTokens: 1800 });
    const content = result.choices?.[0]?.message?.content;
    const answer = typeof content === "string"
      ? content
      : Array.isArray(content)
        ? content.filter((part): part is { type: "text"; text: string } => part.type === "text").map(part => part.text).join("\n")
        : "";
    if (!answer.trim()) return json(res, 502, { error: { code: "empty_ai_response", message: "AI provider returned an empty response." } });
    return json(res, 200, { answer, model: result.model });
  } catch (error) {
    const status = typeof error === "object" && error !== null && "status" in error && typeof error.status === "number" ? error.status : 502;
    const message = status === 401 ? "A valid signed-in session is required." : status === 503 ? "Authentication or AI provider configuration is incomplete." : "AI provider request failed. Check the Preview runtime logs.";
    console.error("[AI Chat API]", status, error instanceof Error ? error.message : "unknown error");
    return json(res, status, { error: { code: status === 401 ? "unauthorized" : status === 503 ? "service_not_configured" : "ai_request_failed", message } });
  }
}
