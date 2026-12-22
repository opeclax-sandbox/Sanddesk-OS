import { COOKIE_NAME, getCookie, verifyAdminCookie } from "../../_shared/admin-auth";

interface Env { ADMIN_SESSION_SECRET: string }

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const valid = await verifyAdminCookie(getCookie(request), env.ADMIN_SESSION_SECRET || "");
  if (!valid) return Response.json({ authenticated: false }, { status: 401, headers: { "Cache-Control": "no-store" } });
  return Response.json({ authenticated: true, role: "admin" }, { headers: { "Cache-Control": "no-store" } });
};
