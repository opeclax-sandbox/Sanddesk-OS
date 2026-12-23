import type { Express, Request, Response } from "express";
import { sdk } from "./sdk";

const MAX_INPUT_CHARS = 12_000;
const DEFAULT_TIMEOUT_MS = 45_000;

function sendError(res: Response, status: number, code: string, message: string) {
  return res.status(status).json({ ok: false, error: { code, message } });
}

export function registerAgenticRoutes(app: Express) {
  app.get("/api/agentic/status", (_req, res) => {
    const enabled = process.env.OPENAI_AGENTIC_ENABLED === "true";
    const configured = Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_AGENTIC_MODEL);
    res.set("Cache-Control", "no-store").json({
      ok: true,
      provider: "openai",
      api: "responses",
      enabled: enabled && configured,
      configured,
      model: configured ? process.env.OPENAI_AGENTIC_MODEL : null,
      capabilities: ["responses", "server-side-secret", "request-timeout", "usage-metadata"],
      unavailable: ["shared-d1-storage", "mcp-runtime", "skills-runtime", "streaming"],
    });
  });

  app.post("/api/agentic/respond", async (req: Request, res: Response) => {
    let user: unknown = null;
    try { user = await sdk.authenticateRequest(req); } catch { user = null; }
    if (!user) return sendError(res, 401, "AUTH_REQUIRED", "Đăng nhập trước khi chạy Agent.");
    if (process.env.OPENAI_AGENTIC_ENABLED !== "true") {
      return sendError(res, 503, "PROVIDER_DISABLED", "OpenAI provider đang OFF. Chưa có request hoặc chi phí API nào được tạo.");
    }
    const apiKey = process.env.OPENAI_API_KEY;
    const model = process.env.OPENAI_AGENTIC_MODEL;
    if (!apiKey || !model) return sendError(res, 503, "PROVIDER_NOT_CONFIGURED", "Thiếu cấu hình server-side OPENAI_API_KEY hoặc OPENAI_AGENTIC_MODEL.");
    const input = typeof req.body?.input === "string" ? req.body.input.trim() : "";
    const instructions = typeof req.body?.instructions === "string" ? req.body.instructions.slice(0, 4_000) : undefined;
    if (!input) return sendError(res, 400, "EMPTY_INPUT", "Nội dung đầu vào không được để trống.");
    if (input.length > MAX_INPUT_CHARS) return sendError(res, 413, "INPUT_TOO_LARGE", "Đầu vào vượt quá giới hạn 12.000 ký tự.");

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
    try {
      const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, input, ...(instructions ? { instructions } : {}), store: false }),
        signal: controller.signal,
      });
      const payload = await response.json().catch(() => null) as Record<string, any> | null;
      if (!response.ok) {
        const message = typeof payload?.error?.message === "string" ? payload.error.message : "OpenAI Responses API request failed.";
        return sendError(res, response.status >= 500 ? 502 : response.status, "UPSTREAM_ERROR", message.slice(0, 500));
      }
      const outputText = typeof payload?.output_text === "string" ? payload.output_text : "";
      return res.set("Cache-Control", "no-store").json({
        ok: true,
        responseId: payload?.id ?? null,
        outputText,
        usage: payload?.usage ?? null,
        model: payload?.model ?? model,
      });
    } catch (error) {
      if (controller.signal.aborted) return sendError(res, 504, "UPSTREAM_TIMEOUT", "OpenAI request vượt quá 45 giây.");
      return sendError(res, 502, "UPSTREAM_UNAVAILABLE", "Không thể kết nối OpenAI Responses API.");
    } finally {
      clearTimeout(timeout);
    }
  });
}
