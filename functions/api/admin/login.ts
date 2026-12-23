import { cookieHeader, createAdminCookie, SESSION_SECONDS, verifyAdminPassword } from "../../_shared/admin-auth";

interface Env {
  SANDDESK_DB: D1Database;
  ADMIN_USERNAME?: string;
  ADMIN_PASSWORD_HASH?: string;
  ADMIN_SESSION_SECRET?: string;
}

const attempts = new Map<string, { count: number; resetAt: number }>();
const noStore = { "Cache-Control": "no-store" };

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.SANDDESK_DB || !env.ADMIN_SESSION_SECRET) {
    return Response.json({ error: "D1 hoặc khóa phiên quản trị chưa được cấu hình." }, { status: 503, headers: noStore });
  }
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const now = Date.now();
  const current = attempts.get(ip);
  if (current && current.resetAt > now && current.count >= 5) {
    return Response.json({ error: "Quá nhiều lần đăng nhập. Thử lại sau 15 phút." }, { status: 429, headers: { ...noStore, "Retry-After": String(Math.ceil((current.resetAt - now) / 1000)) } });
  }
  let body: { username?: unknown; password?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: "Dữ liệu đăng nhập không hợp lệ." }, { status: 400, headers: noStore }); }
  const username = typeof body.username === "string" ? body.username.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!username || !password || password.length > 256) return Response.json({ error: "Tài khoản hoặc mật khẩu không chính xác." }, { status: 401, headers: noStore });

  let admin = await env.SANDDESK_DB.prepare("SELECT id,email,passwordHash FROM users WHERE role='admin' AND email=? LIMIT 1").bind(username).first<{id:number;email:string;passwordHash:string|null}>();

  // One-time compatibility bootstrap: migrate the current Preview credentials into D1
  // on the first successful login. Remove the two legacy variables after this is verified.
  if (!admin && env.ADMIN_USERNAME && env.ADMIN_PASSWORD_HASH && username === env.ADMIN_USERNAME) {
    if (await verifyAdminPassword(password, env.ADMIN_PASSWORD_HASH)) {
      await env.SANDDESK_DB.prepare(
        "INSERT INTO users (openId,name,email,loginMethod,passwordHash,role) VALUES ('sanddesk-admin','Administrator',?,'admin-password',?,'admin') ON CONFLICT(openId) DO UPDATE SET email=excluded.email,passwordHash=excluded.passwordHash,role='admin'"
      ).bind(username, env.ADMIN_PASSWORD_HASH).run();
      admin = await env.SANDDESK_DB.prepare("SELECT id,email,passwordHash FROM users WHERE openId='sanddesk-admin' LIMIT 1").first<{id:number;email:string;passwordHash:string|null}>();
    }
  }

  const valid = !!admin?.passwordHash && await verifyAdminPassword(password, admin.passwordHash);
  if (!valid) {
    const next = current && current.resetAt > now ? current : { count: 0, resetAt: now + 15 * 60 * 1000 };
    next.count += 1; attempts.set(ip, next);
    return Response.json({ error: "Tài khoản hoặc mật khẩu không chính xác." }, { status: 401, headers: noStore });
  }
  attempts.delete(ip);
  const token = await createAdminCookie(env.ADMIN_SESSION_SECRET);
  return Response.json({ success: true }, { headers: { "Set-Cookie": cookieHeader(token, SESSION_SECONDS), ...noStore } });
};
