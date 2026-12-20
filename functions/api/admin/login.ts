import { cookieHeader, createAdminCookie, SESSION_SECONDS, verifyAdminPassword } from "../../_shared/admin-auth";

interface Env {
  ADMIN_USERNAME?: string;
  ADMIN_PASSWORD_HASH?: string;
  ADMIN_SESSION_SECRET?: string;
}

const attempts = new Map<string, { count: number; resetAt: number }>();

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const missing = (["ADMIN_USERNAME", "ADMIN_PASSWORD_HASH", "ADMIN_SESSION_SECRET"] as const).filter((key) => !env[key]);
  if (missing.length) {
    return Response.json({ error: "Preview chưa được cấu hình đầy đủ thông tin xác thực quản trị.", missing }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const now = Date.now();
  const current = attempts.get(ip);
  if (current && current.resetAt > now && current.count >= 5) {
    return Response.json({ error: "Quá nhiều lần đăng nhập. Thử lại sau 15 phút." }, { status: 429, headers: { "Retry-After": String(Math.ceil((current.resetAt - now) / 1000)), "Cache-Control": "no-store" } });
  }
  let body: { username?: unknown; password?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: "Dữ liệu đăng nhập không hợp lệ." }, { status: 400, headers: { "Cache-Control": "no-store" } }); }
  const username = typeof body.username === "string" ? body.username : "";
  const password = typeof body.password === "string" ? body.password : "";
  const usernameOk = username.length > 0 && username === env.ADMIN_USERNAME;
  const passwordOk = password.length > 0 && password.length <= 256 && await verifyAdminPassword(password, env.ADMIN_PASSWORD_HASH);
  if (!usernameOk || !passwordOk) {
    const next = current && current.resetAt > now ? current : { count: 0, resetAt: now + 15 * 60 * 1000 };
    next.count += 1; attempts.set(ip, next);
    return Response.json({ error: "Tài khoản hoặc mật khẩu không chính xác." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  attempts.delete(ip);
  const token = await createAdminCookie(env.ADMIN_SESSION_SECRET);
  return Response.json({ success: true }, { headers: { "Set-Cookie": cookieHeader(token, SESSION_SECONDS), "Cache-Control": "no-store" } });
};
