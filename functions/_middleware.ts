import { getCookie, verifyAdminCookie } from "./_shared/admin-auth";

interface Env { ADMIN_SESSION_SECRET: string }

const protectedPaths = new Set(["/", "/desktop", "/cloud", "/control", "/ide"]);

export const onRequest: PagesFunction<Env> = async ({ request, env, next }) => {
  const url = new URL(request.url);
  if (!protectedPaths.has(url.pathname)) return next();
  const valid = await verifyAdminCookie(getCookie(request), env.ADMIN_SESSION_SECRET || "");
  if (valid) return next();
  const target = new URL("/login", url.origin);
  target.searchParams.set("next", url.pathname);
  return Response.redirect(target.toString(), 302);
};
