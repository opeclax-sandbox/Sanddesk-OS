export const COOKIE_NAME = "webdev_app_session";
export const SESSION_SECONDS = 8 * 60 * 60;

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function verifyAdminPassword(password: string, encoded: string): Promise<boolean> {
  const [algorithm, iterationsText, saltText, expectedText] = encoded.split("$");
  const iterations = Number(iterationsText);
  if (algorithm !== "pbkdf2" || !Number.isInteger(iterations) || iterations < 100000 || iterations > 1000000 || !saltText || !expectedText) return false;
  try {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: fromBase64Url(saltText), iterations }, key, 256);
    const actual = new Uint8Array(bits);
    const expected = fromBase64Url(expectedText);
    if (actual.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
    return diff === 0;
  } catch { return false; }
}

export async function createAdminCookie(secret: string, now = Date.now()): Promise<string> {
  const issuedAt = Math.floor(now / 1000);
  const payload = toBase64Url(new TextEncoder().encode(JSON.stringify({
    openId: "sanddesk-admin",
    appId: "sanddesk-admin",
    name: "Administrator",
    iat: issuedAt,
    exp: issuedAt + SESSION_SECONDS,
  })));
  const header = toBase64Url(new TextEncoder().encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const signingInput = header + "." + payload;
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(secret), new TextEncoder().encode(signingInput));
  return signingInput + "." + toBase64Url(new Uint8Array(signature));
}

export async function verifyAdminCookie(cookie: string | null | undefined, secret: string, now = Date.now()): Promise<boolean> {
  if (!cookie || !secret || cookie.length > 4096) return false;
  const parts = cookie.split(".");
  if (parts.length !== 3) return false;
  try {
    const header = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[0])));
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[1])));
    if (header.alg !== "HS256" || header.typ !== "JWT") return false;
    const nowSeconds = Math.floor(now / 1000);
    if (payload.openId !== "sanddesk-admin" || payload.appId !== "sanddesk-admin" || payload.name !== "Administrator") return false;
    if (!Number.isInteger(payload.iat) || !Number.isInteger(payload.exp) || payload.exp <= nowSeconds || payload.iat > nowSeconds + 60 || payload.exp > payload.iat + SESSION_SECONDS) return false;
    return await crypto.subtle.verify("HMAC", await hmacKey(secret), fromBase64Url(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
  } catch { return false; }
}

export function getCookie(request: Request): string | null {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === COOKIE_NAME) return rest.join("=") || null;
  }
  return null;
}

export function cookieHeader(value: string, maxAge = SESSION_SECONDS): string {
  return COOKIE_NAME + "=" + value + "; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=" + maxAge;
}
