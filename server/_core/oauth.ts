import { randomBytes, timingSafeEqual } from "node:crypto";
import { COOKIE_NAME, ONE_YEAR_MS, OAUTH_STATE_COOKIE, decodeOAuthState } from "@shared/const";
import { parse as parseCookieHeader } from "cookie";
import type { Express, Request, Response } from "express";
import * as db from "../db";
import { getSessionCookieOptions } from "./cookies";
import { sdk } from "./sdk";

const GITHUB_STATE_COOKIE = "__Host-github_oauth_state";
const GITHUB_REDIRECT_URI =
  "https://feat-unified-ecosystem-contr.sanddesk-os-preview.pages.dev/api/oauth/github/callback";

function getQueryParam(req: Request, key: string): string | undefined {
  const value = req.query[key];
  return typeof value === "string" ? value : undefined;
}

function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function githubCredentials() {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("GitHub OAuth is not configured");
  return { clientId, clientSecret };
}

type GitHubProfile = {
  id: number;
  login: string;
  name: string | null;
  email: string | null;
};

async function getVerifiedEmail(accessToken: string): Promise<string | null> {
  const response = await fetch("https://api.github.com/user/emails", {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${accessToken}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "Sanddesk-OS",
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) return null;
  const emails = (await response.json()) as Array<{
    email?: unknown;
    primary?: unknown;
    verified?: unknown;
  }>;
  const selected = emails.find((entry) => entry.primary === true && entry.verified === true);
  return typeof selected?.email === "string" ? selected.email : null;
}

export function registerOAuthRoutes(app: Express) {
  // GitHub OAuth start: state is random, one-time, host-only and HTTP-only.
  app.get("/api/oauth/github", (_req: Request, res: Response) => {
    try {
      const { clientId } = githubCredentials();
      const state = randomBytes(32).toString("hex");
      res.cookie(GITHUB_STATE_COOKIE, state, {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        path: "/",
        maxAge: 10 * 60 * 1000,
      });
      const url = new URL("https://github.com/login/oauth/authorize");
      url.searchParams.set("client_id", clientId);
      url.searchParams.set("redirect_uri", GITHUB_REDIRECT_URI);
      url.searchParams.set("scope", "read:user user:email");
      url.searchParams.set("state", state);
      res.redirect(302, url.toString());
    } catch (error) {
      console.error("[GitHub OAuth] Start failed", error instanceof Error ? error.message : "unknown error");
      res.status(503).json({ error: "GitHub login is not configured" });
    }
  });

  app.get("/api/oauth/github/callback", async (req: Request, res: Response) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");
    const cookies = parseCookieHeader(req.headers.cookie ?? "");
    const expectedState = cookies[GITHUB_STATE_COOKIE];

    res.clearCookie(GITHUB_STATE_COOKIE, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
    });

    if (getQueryParam(req, "error")) {
      res.redirect(302, "/login?error=github_access_denied");
      return;
    }
    if (!code || !state || !expectedState || !safeEqual(state, expectedState)) {
      res.status(403).json({ error: "Invalid or expired GitHub OAuth state" });
      return;
    }

    try {
      const { clientId, clientSecret } = githubCredentials();
      const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          "User-Agent": "Sanddesk-OS",
        },
        body: JSON.stringify({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: GITHUB_REDIRECT_URI,
          state,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!tokenResponse.ok) throw new Error("GitHub token exchange failed");
      const token = (await tokenResponse.json()) as {
        access_token?: unknown;
        error?: unknown;
      };
      if (typeof token.access_token !== "string" || token.error) {
        throw new Error("GitHub did not return an access token");
      }

      const profileResponse = await fetch("https://api.github.com/user", {
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token.access_token}`,
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "Sanddesk-OS",
        },
        signal: AbortSignal.timeout(10_000),
      });
      if (!profileResponse.ok) throw new Error("GitHub profile lookup failed");
      const profile = (await profileResponse.json()) as GitHubProfile;
      if (!Number.isSafeInteger(profile.id) || profile.id <= 0 || typeof profile.login !== "string") {
        throw new Error("GitHub profile response was invalid");
      }

      const email =
        (typeof profile.email === "string" && profile.email) ||
        (await getVerifiedEmail(token.access_token));
      const openId = `github:${profile.id}`;
      const displayName = (profile.name || profile.login).slice(0, 255);

      await db.upsertUser({
        openId,
        name: displayName,
        email: email ?? null,
        loginMethod: "github",
        lastSignedIn: new Date(),
      });

      const sessionToken = await sdk.createSessionToken(openId, {
        name: displayName,
        expiresInMs: ONE_YEAR_MS,
      });
      res.cookie(COOKIE_NAME, sessionToken, {
        ...getSessionCookieOptions(req),
        maxAge: ONE_YEAR_MS,
      });
      res.redirect(302, "/");
    } catch (error) {
      console.error(
        "[GitHub OAuth] Callback failed",
        error instanceof Error ? error.message : "unknown error",
      );
      res.redirect(302, "/login?error=github_login_failed");
    }
  });

  // Legacy Manus callback retained temporarily for existing integrations.
  app.get("/api/oauth/callback", async (req: Request, res: Response) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");
    if (!code || !state) {
      res.status(400).json({ error: "code and state are required" });
      return;
    }
    const { nonce } = decodeOAuthState(state);
    const expectedNonce = parseCookieHeader(req.headers.cookie ?? "")[OAUTH_STATE_COOKIE];
    if (!nonce || nonce !== expectedNonce) {
      res.status(403).json({ error: "invalid oauth state" });
      return;
    }
    res.clearCookie(OAUTH_STATE_COOKIE, { path: "/", secure: true, sameSite: "none" });
    try {
      const tokenResponse = await sdk.exchangeCodeForToken(code, state);
      const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);
      if (!userInfo.openId) {
        res.status(400).json({ error: "openId missing from user info" });
        return;
      }
      await db.upsertUser({
        openId: userInfo.openId,
        name: userInfo.name || null,
        email: userInfo.email ?? null,
        loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
        lastSignedIn: new Date(),
      });
      const sessionToken = await sdk.createSessionToken(userInfo.openId, {
        name: userInfo.name || "",
        expiresInMs: ONE_YEAR_MS,
      });
      res.cookie(COOKIE_NAME, sessionToken, {
        ...getSessionCookieOptions(req),
        maxAge: ONE_YEAR_MS,
      });
      res.redirect(302, "/");
    } catch (error) {
      console.error("[OAuth] Legacy callback failed", error instanceof Error ? error.message : "unknown error");
      res.status(500).json({ error: "OAuth callback failed" });
    }
  });
}
