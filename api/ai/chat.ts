import type { IncomingMessage, ServerResponse } from "node:http";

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

function localReview(prompt: string, code: string, filePath: string): string {
  const lines = code.split("\n");
  const findings: string[] = [];
  const checks: Array<[RegExp, string]> = [
    [/\\beval\\s*\\(/, "Uses eval(); avoid executing dynamically constructed code."],
    [/\\bnew Function\\s*\\(/, "Uses the Function constructor; this can execute arbitrary code."],
    [/\\bTODO\\b|\\bFIXME\\b/, "Contains TODO/FIXME markers that may represent unfinished work."],
    [/\\bany\\b/, "Contains the TypeScript any type; consider a narrower type."],
    [/console\\.(log|debug)\\s*\\(/, "Contains console logging; remove sensitive or noisy output before release."],
    [/process\\.env\\.[A-Z0-9_]+/, "Reads environment configuration; verify required variables are documented and validated."],
    [/dangerouslySetInnerHTML/, "Uses dangerouslySetInnerHTML; sanitize untrusted content before rendering."],
    [/\\bfetch\\s*\\(/, "Makes network requests; verify error handling, timeouts, and response validation."],
  ];
  for (const [pattern, message] of checks) if (pattern.test(code)) findings.push("- " + message);
  const promptLower = prompt.toLowerCase();
  const asksReview = /review|audit|check|security|bug|lỗi|kiểm tra|đánh giá/.test(promptLower);
  const asksExplain = /explain|what does|how does|giải thích|là gì/.test(promptLower);
  const asksRefactor = /refactor|clean|improve|tối ưu|sửa|fix/.test(promptLower);
  const header = "Local mode · no Manus API key or external AI provider is used.\nFile: " + (filePath || "(unspecified)") + "\n";
  if (!code.trim()) return header + "\nNo code context was supplied. Open a text file or paste code into the editor, then ask again.";
  if (asksReview || asksRefactor) {
    const result = findings.length ? findings.join("\n") : "- No matches found in the built-in static checks.";
    return header + "\nStatic review results (" + lines.length + " lines):\n" + result +
      "\n\nThis is a deterministic local check, not an AI-generated security audit. Review the code and tests before applying changes.";
  }
  if (asksExplain) {
    const preview = lines.slice(0, 24).map((line, index) => String(index + 1).padStart(3, " ") + "  " + line).join("\n");
    return header + "\nThe file contains " + lines.length + " lines and " + code.length + " characters. The local assistant cannot infer full program behavior without executing the project. First 24 lines:\n\n" + preview;
  }
  return header + "\nAvailable local actions: static review, identify common risky patterns, count lines, and show a source preview. No external model is connected, so this mode does not generate novel code or claim to understand the full repository.\n\nRequest received: " + prompt.slice(0, 1000);
}

export default async function aiChat(req: ApiRequest, res: ServerResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return json(res, 405, { error: { code: "method_not_allowed", message: "Use POST." } });
  }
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
  if (body.mode === "agent") {
    return json(res, 200, {
      answer: "Local Agent mode is active without external AI credentials. Automatic multi-file patch generation is unavailable in this mode. Edit files directly in the editor, inspect the diff, and use the existing reviewed-apply workflow when repository authorization is available.",
      provider: "local",
      capabilities: ["direct-editor-editing", "local-static-review"],
    });
  }
  const answer = localReview(
    body.prompt.trim(),
    typeof body.code === "string" ? body.code : "",
    typeof body.filePath === "string" ? body.filePath.slice(0, 240) : "",
  );
  return json(res, 200, { answer, provider: "local", capabilities: ["static-review", "source-preview", "basic-pattern-checks"] });
}
