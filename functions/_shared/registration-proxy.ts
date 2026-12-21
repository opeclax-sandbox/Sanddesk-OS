interface BackendEnv { SANDDESK_BACKEND_URL?: string }

export async function proxyRegistrationRequest(request: Request, env: BackendEnv): Promise<Response> {
  const origin = (env.SANDDESK_BACKEND_URL || "").trim().replace(/\/$/, "");
  if (!origin) {
    return Response.json({ error: "Registration backend is not configured." }, {
      status: 503, headers: { "Cache-Control": "no-store" },
    });
  }
  let target: URL;
  try {
    target = new URL(request.url);
    const base = new URL(origin);
    target.protocol = base.protocol;
    target.host = base.host;
    target.pathname = target.pathname.replace(/^\/api\/registration/, "/api/registration");
  } catch {
    return Response.json({ error: "Registration backend URL is invalid." }, { status: 503 });
  }
  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.set("x-forwarded-host", new URL(request.url).host);
  try {
    const upstream = await fetch(new Request(target, {
      method: request.method,
      headers,
      body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
      redirect: "manual",
    }));
    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.set("Cache-Control", "no-store");
    return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: responseHeaders });
  } catch {
    return Response.json({ error: "Registration backend is unavailable." }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
