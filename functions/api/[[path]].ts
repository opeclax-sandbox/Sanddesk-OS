interface Env {
  API_PROXY_ORIGIN?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
}

const DEFAULT_API_PROXY_ORIGIN =
  "https://sanddesk-os-preview-api.huynhthuongg2505-f9b.workers.dev";

/**
 * Forward /api/* through the Pages origin so browser requests and session
 * cookies remain same-origin. The upstream Worker owns Vercel protection
 * bypass credentials; no secret is exposed to the browser bundle.
 */
export async function onRequest(context: PagesContext): Promise<Response> {
  const incoming = new URL(context.request.url);
  const upstreamOrigin = (
    context.env.API_PROXY_ORIGIN || DEFAULT_API_PROXY_ORIGIN
  ).replace(/\/$/, "");

  const target = new URL(
    incoming.pathname + incoming.search,
    upstreamOrigin,
  );

  const upstreamRequest = new Request(target.toString(), context.request);
  return fetch(upstreamRequest);
}
