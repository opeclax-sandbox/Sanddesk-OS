const json = (data, status = 200, origin = "") => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...(origin ? { "access-control-allow-origin": origin, "access-control-allow-credentials": "true", "vary": "Origin" } : {}) } });
const allowedOrigin = (origin) => origin === "https://zskbot.github.io" || /^https:\/\/[a-z0-9-]+\.opeclax-sandbox\.pages\.dev$/.test(origin || "");
const PREVIEW_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>OPECLAX Agentic Preview</title>
<style>
:root{color-scheme:dark;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;background:#050505;color:#eee}*{box-sizing:border-box}body{margin:0}header{height:58px;border-bottom:1px solid #292929;display:flex;align-items:center;justify-content:space-between;padding:0 20px}main{max-width:1080px;margin:0 auto;padding:24px 16px}.eyebrow{font-size:10px;letter-spacing:.18em;color:#888;text-transform:uppercase}h1{font-size:26px;margin:8px 0}p{color:#999;font-size:12px;line-height:1.7}.panel{border:1px solid #303030;padding:16px;margin-top:16px}.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}button,a.button{height:36px;padding:0 12px;border:1px solid #555;background:#080808;color:#eee;font:inherit;font-size:11px;display:inline-flex;align-items:center;text-decoration:none;cursor:pointer}button:hover,a.button:hover{background:#fff;color:#000}button:disabled{opacity:.4;cursor:not-allowed}textarea,pre{width:100%;background:#090909;border:1px solid #333;color:#eee;padding:12px;font:12px/1.6 ui-monospace,monospace;overflow:auto}textarea{min-height:190px;resize:vertical}pre{min-height:150px;white-space:pre-wrap;overflow-wrap:anywhere}.muted{color:#777;font-size:10px}.status{border:1px solid #333;padding:10px;font-size:11px;color:#aaa;margin-top:12px}.ok{color:#8be0b2}.warn{color:#f3c875}label{display:block;margin:14px 0 8px;font-size:10px;text-transform:uppercase;letter-spacing:.12em;color:#999}
</style></head><body><header><div><strong>OPECLAX</strong> <span class="muted">AGENTIC PREVIEW</span></div><div class="muted">GITHUB OAUTH · D1</div></header>
<main><div class="eyebrow">Isolated preview environment</div><h1>Shared workspace console</h1><p>This console writes to the dedicated Agentic Preview D1 database. Records are scoped to your authenticated GitHub account. The workflow engine remains simulation-only and the OpenAI provider is OFF.</p>
<section class="panel"><div class="row"><button id="load">Load shared workspace</button><button id="save">Save test snapshot</button><button id="events">Refresh event log</button></div><div id="status" class="status">Checking Access identity and D1…</div>
<label for="payload">Workspace snapshot JSON</label><textarea id="payload" spellcheck="false">{
  "agents": [
    {
      "id": "preview-agent",
      "name": "Preview Agent",
      "role": "D1 persistence smoke test",
      "tools": [],
      "enabled": true
    }
  ],
  "workflows": [],
  "runs": []
}</textarea>
<label>Live result</label><pre id="output">Waiting for API response…</pre><div class="muted">The Save button performs a real upsert. Reopen this URL after GitHub login to verify persistence across sessions.</div></section>
</main><script>
const $=id=>document.getElementById(id);
async function api(path,options){const response=await fetch(path,Object.assign({credentials:"include",cache:"no-store"},options||{}));const raw=await response.text();let data;try{data=JSON.parse(raw)}catch{throw new Error("HTTP "+response.status+" · Access session may need refresh")}if(!response.ok)throw new Error(data.message||data.error||("HTTP "+response.status));return data}
async function refresh(){const status=await api("/api/agentic/status");const signin=$("signin"),logout=$("logout");if(signin)signin.style.display=status.authenticated?"none":"inline-flex";if(logout)logout.style.display=status.authenticated?"inline-flex":"none";if(!status.authenticated){$("status").innerHTML='<span class="warn">SIGN IN REQUIRED</span> · Select “Sign in with GitHub”';$("output").textContent=JSON.stringify(status,null,2);return}const records=await api("/api/agentic/records?type=workspace&limit=5");$("status").innerHTML='<span class="ok">SIGNED IN</span> · @'+(status.identity||"GitHub user")+' · D1 '+status.storage;$("output").textContent=JSON.stringify({status,records},null,2)}
$("load").onclick=async()=>{try{await refresh()}catch(e){$("status").innerHTML='<span class="warn">NEEDS ATTENTION</span> · '+e.message;$("output").textContent=String(e)}};
$("save").onclick=async()=>{try{const payload=JSON.parse($("payload").value);const saved=await api("/api/agentic/records",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({type:"workspace",name:"default",payload})});await refresh();$("output").textContent=JSON.stringify({saved},null,2)+"\n\n"+$("output").textContent}catch(e){$("status").innerHTML='<span class="warn">SAVE FAILED</span> · '+e.message;$("output").textContent=String(e)}};
$("logout").onclick=async()=>{try{await api("/auth/logout",{method:"POST"});location.reload()}catch(e){$("output").textContent=String(e)}};
$("events").onclick=async()=>{try{const events=await api("/api/agentic/events?limit=50");$("output").textContent=JSON.stringify(events,null,2)}catch(e){$("output").textContent=String(e)}};
void refresh().catch(e=>{$("status").innerHTML='<span class="warn">ACCESS REQUIRED</span> · '+e.message;$("output").textContent=String(e)});
</script></body></html>`;


const cookieValue = (request, name) => {
  const raw = request.headers.get("Cookie") || "";
  const item = raw.split(";").map(part => part.trim()).find(part => part.startsWith(name + "="));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : "";
};
const randomHex = (length = 32) => {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
};
const sha256 = async value => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
};
const clearCookie = name => name + "=; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=0";
const sessionCookie = token => "agentic_session=" + encodeURIComponent(token) + "; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=604800";
const stateCookie = (state, returnTo = "") => "agentic_oauth_state=" + encodeURIComponent(JSON.stringify({ state, returnTo })) + "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600";
const readSession = async (request, env) => {
  const authorization = request.headers.get("Authorization") || "";
  const bearer = authorization.match(/^Bearer\s+([a-f0-9]{64})$/i)?.[1] || "";
  const token = bearer || cookieValue(request, "agentic_session");
  if (!token || token.length < 40) return null;
  const tokenHash = await sha256(token);
  const row = await env.DB.prepare("SELECT owner_id, github_login FROM agentic_sessions WHERE session_hash = ? AND expires_at > ?").bind(tokenHash, new Date().toISOString()).first();
  return row ? { ownerId: row.owner_id, login: row.github_login, tokenHash } : null;
};

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin") || "";
    const corsOrigin = allowedOrigin(origin) ? origin : "";
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...(corsOrigin ? { "access-control-allow-origin": corsOrigin, "access-control-allow-credentials": "true", "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "content-type,authorization", "access-control-max-age": "86400", "vary": "Origin" } : {}) } });
    const url = new URL(request.url);
    const session = await readSession(request, env);
    if ((url.pathname === "/" || url.pathname === "/preview") && request.method === "GET") {
      const html = PREVIEW_HTML.replace("CLOUDFLARE ACCESS · D1", "GITHUB OAUTH · D1").replace("Records are scoped to your authenticated Cloudflare Access identity.", "Records are scoped to your authenticated GitHub account.").replace("Reopen this URL after Access login", "Reopen this URL after GitHub login").replace('<div class="row"><button id="load">Load shared workspace</button>', '<div class="row"><a class="button" id="signin" href="/auth/github">Sign in with GitHub</a><button id="logout" type="button" style="display:none">Sign out</button><button id="load">Load shared workspace</button>');
      return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
    }
    if (url.pathname === "/auth/github" && request.method === "GET") {
      if (!env.GITHUB_CLIENT_ID) return json({ ok: false, error: "OAUTH_NOT_CONFIGURED", message: "GitHub OAuth Client ID is not configured." }, 503);
      const state = randomHex(24);
      const requestedReturnTo = url.searchParams.get("return_to") || "";
      let returnTo = "";
      if (requestedReturnTo) {
        try { const target = new URL(requestedReturnTo); if (target.protocol !== "https:" || !allowedOrigin(target.origin)) return json({ ok: false, error: "RETURN_URL_NOT_ALLOWED" }, 400); returnTo = target.toString().split("#")[0]; }
        catch { return json({ ok: false, error: "INVALID_RETURN_URL" }, 400); }
      }
      const callback = new URL("/auth/callback", url.origin).toString();
      const authorize = new URL("https://github.com/login/oauth/authorize");
      authorize.searchParams.set("client_id", env.GITHUB_CLIENT_ID);
      authorize.searchParams.set("redirect_uri", callback);
      authorize.searchParams.set("scope", "read:user");
      authorize.searchParams.set("state", state);
      return new Response(null, { status: 302, headers: { location: authorize.toString(), "set-cookie": stateCookie(state, returnTo), "cache-control": "no-store" } });
    }
    if (url.pathname === "/auth/callback" && request.method === "GET") {
      const state = url.searchParams.get("state") || "";
      let savedState = null;
      try { savedState = JSON.parse(cookieValue(request, "agentic_oauth_state") || "null"); } catch { savedState = null; }
      const code = url.searchParams.get("code") || "";
      if (!state || !savedState?.state || state !== savedState.state || !code) return new Response("GitHub OAuth state validation failed. Return to Preview and try again.", { status: 400, headers: { "set-cookie": clearCookie("agentic_oauth_state") } });
      if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) return new Response("GitHub OAuth is not fully configured. Ask the Preview administrator to set Worker secrets.", { status: 503, headers: { "set-cookie": clearCookie("agentic_oauth_state") } });
      const callback = new URL("/auth/callback", url.origin).toString();
      const tokenResponse = await fetch("https://github.com/login/oauth/access_token", { method: "POST", headers: { accept: "application/json", "content-type": "application/json" }, body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code, redirect_uri: callback }) });
      const tokenData = await tokenResponse.json().catch(() => ({}));
      if (!tokenResponse.ok || !tokenData.access_token) return new Response("GitHub token exchange failed. Check the OAuth App callback URL and Worker secrets.", { status: 502, headers: { "set-cookie": clearCookie("agentic_oauth_state") } });
      const userResponse = await fetch("https://api.github.com/user", { headers: { authorization: "Bearer " + tokenData.access_token, accept: "application/vnd.github+json", "user-agent": "OPECLAX-Agentic-Preview" } });
      const githubUser = await userResponse.json().catch(() => ({}));
      if (!userResponse.ok || !githubUser.id || !githubUser.login) return new Response("Could not verify the GitHub account.", { status: 502, headers: { "set-cookie": clearCookie("agentic_oauth_state") } });
      const allowedUsers = String(env.GITHUB_ALLOWED_USERS || "").split(",").map(value => value.trim().toLowerCase()).filter(Boolean);
      if (!allowedUsers.includes(String(githubUser.login).toLowerCase())) return new Response("This GitHub account is not allowed to use this Preview.", { status: 403, headers: { "set-cookie": clearCookie("agentic_oauth_state") } });
      const ownerId = "github:" + String(githubUser.id);
      const token = randomHex(32);
      const now = new Date();
      const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
      await env.DB.prepare("INSERT INTO agentic_sessions (session_hash, owner_id, github_login, created_at, expires_at) VALUES (?, ?, ?, ?, ?)").bind(await sha256(token), ownerId, String(githubUser.login).slice(0, 80), now.toISOString(), expires).run();
      const returnTo = typeof savedState.returnTo === "string" ? savedState.returnTo : "";
      const destination = returnTo ? returnTo + "#agentic_token=" + encodeURIComponent(token) : "/preview";
      const headers = new Headers({ location: destination, "cache-control": "no-store", "referrer-policy": "no-referrer" });
      headers.append("set-cookie", sessionCookie(token));
      headers.append("set-cookie", clearCookie("agentic_oauth_state"));
      return new Response(null, { status: 302, headers });
    }
    if (url.pathname === "/auth/logout" && request.method === "POST") {
      if (origin !== url.origin && !allowedOrigin(origin)) return json({ ok: false, error: "ORIGIN_NOT_ALLOWED" }, 403);
      if (session?.tokenHash) await env.DB.prepare("DELETE FROM agentic_sessions WHERE session_hash = ?").bind(session.tokenHash).run();
      return new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json", "cache-control": "no-store", "set-cookie": clearCookie("agentic_session"), ...(corsOrigin ? { "access-control-allow-origin": corsOrigin, "access-control-allow-credentials": "true", "vary": "Origin" } : {}) } });
    }
    if (url.pathname === "/health" && request.method === "GET") {
      try { await env.DB.prepare("SELECT 1 AS ok").first(); return json({ ok: true, service: "opeclax-agentic-preview-api", storage: "d1", database: "connected" }, 200, corsOrigin); }
      catch { return json({ ok: false, service: "opeclax-agentic-preview-api", storage: "d1", database: "unavailable" }, 503, corsOrigin); }
    }
    if (url.pathname === "/api/agentic/status" && request.method === "GET") return json({ ok: true, provider: "openai", api: "responses", enabled: false, configured: false, model: null, storage: "d1", sharedStorage: true, auth: "github-oauth", authenticated: Boolean(session), identity: session?.login ?? null, capabilities: ["shared-records", "event-log", "github-oauth"], unavailable: ["openai-provider", "mcp-runtime", "skills-runtime", "streaming"] }, 200, corsOrigin);
    if (!url.pathname.startsWith("/api/agentic/")) return json({ ok: false, error: "NOT_FOUND" }, 404, corsOrigin);
    if (request.method === "POST" && (!origin || (!corsOrigin && origin !== url.origin))) return json({ ok: false, error: "ORIGIN_NOT_ALLOWED" }, 403);
    const ownerId = session?.ownerId || "";
    if (!ownerId) return json({ ok: false, error: "AUTH_REQUIRED", message: "Sign in with GitHub to use shared Preview storage." }, 401, corsOrigin);
    if (url.pathname === "/api/agentic/records" && request.method === "GET") {
      const type = (url.searchParams.get("type") || "all").slice(0, 64);
      const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 50), 1), 100);
      const result = type === "all"
        ? await env.DB.prepare("SELECT id, record_type AS type, name, payload_json AS payload, created_at AS createdAt, updated_at AS updatedAt, version FROM agentic_records WHERE owner_id = ? ORDER BY updated_at DESC LIMIT ?").bind(ownerId, limit).all()
        : await env.DB.prepare("SELECT id, record_type AS type, name, payload_json AS payload, created_at AS createdAt, updated_at AS updatedAt, version FROM agentic_records WHERE owner_id = ? AND record_type = ? ORDER BY updated_at DESC LIMIT ?").bind(ownerId, type, limit).all();
      return json({ ok: true, records: (result.results || []).map(row => ({ ...row, payload: JSON.parse(row.payload || "{}") })) }, 200, corsOrigin);
    }
    if (url.pathname === "/api/agentic/records" && request.method === "POST") {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== "object") return json({ ok: false, error: "INVALID_JSON" }, 400, corsOrigin);
      const type = typeof body.type === "string" ? body.type.trim().slice(0, 64) : "";
      const name = typeof body.name === "string" ? body.name.trim().slice(0, 160) : "";
      const payload = body.payload && typeof body.payload === "object" ? body.payload : {};
      const serialized = JSON.stringify(payload);
      if (!type || !name) return json({ ok: false, error: "TYPE_AND_NAME_REQUIRED" }, 400, corsOrigin);
      if (serialized.length > 16000) return json({ ok: false, error: "PAYLOAD_TOO_LARGE" }, 413, corsOrigin);
      const id = crypto.randomUUID(), now = new Date().toISOString();
      const saved = await env.DB.prepare("INSERT INTO agentic_records (id, owner_id, record_type, name, payload_json, created_at, updated_at, version) VALUES (?, ?, ?, ?, ?, ?, ?, 1) ON CONFLICT(owner_id, record_type, name) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at, version = agentic_records.version + 1 RETURNING id, version").bind(id, ownerId, type, name, serialized, now, now).first();
      const savedId = saved?.id || id;
      await env.DB.prepare("INSERT INTO agentic_events (id, owner_id, record_id, event_type, payload_json, created_at) VALUES (?, ?, ?, 'record.upserted', ?, ?)").bind(crypto.randomUUID(), ownerId, savedId, JSON.stringify({ type, name, version: saved?.version || 1 }), now).run();
      return json({ ok: true, id: savedId, version: saved?.version || 1, type, name, updatedAt: now }, 200, corsOrigin);
    }
    if (url.pathname === "/api/agentic/events" && request.method === "GET") {
      const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 50), 1), 100);
      const result = await env.DB.prepare("SELECT id, record_id AS recordId, event_type AS type, payload_json AS payload, created_at AS createdAt FROM agentic_events WHERE owner_id = ? ORDER BY created_at DESC LIMIT ?").bind(ownerId, limit).all();
      return json({ ok: true, events: (result.results || []).map(row => ({ ...row, payload: JSON.parse(row.payload || "{}") })) }, 200, corsOrigin);
    }
    return json({ ok: false, error: "NOT_FOUND" }, 404, corsOrigin);
  }
};