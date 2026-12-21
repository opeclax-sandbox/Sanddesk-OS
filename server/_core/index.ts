import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { timingSafeEqual, scryptSync, pbkdf2Sync } from "node:crypto";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { sdk } from "./sdk";
import { getSessionCookieOptions } from "./cookies";
import { COOKIE_NAME } from "@shared/const";
import { registerRegistrationRoutes } from "../registration";

const ADMIN_SESSION_OPEN_ID = "sanddesk-admin";
const ADMIN_SESSION_MS = 8 * 60 * 60 * 1000;
const attempts = new Map<string, { count: number; resetAt: number }>();

function passwordMatches(password: string, encoded: string): boolean {
  const [saltHex, hashHex] = encoded.split(":");
  if (!/^[a-f0-9]{32}$/i.test(saltHex ?? "") || !/^[a-f0-9]{128}$/i.test(hashHex ?? "")) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(password, Buffer.from(saltHex, "hex"), 64);
  return expected.length === actual.length && timingSafeEqual(actual, expected);
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });
  app.post("/api/admin/login", async (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const now = Date.now();
    const current = attempts.get(ip);
    if (current && current.resetAt > now && current.count >= 5) {
      res.set("Retry-After", String(Math.ceil((current.resetAt - now) / 1000))).status(429).json({ error: "Quá nhiều lần đăng nhập. Thử lại sau 15 phút." });
      return;
    }
    const username = typeof req.body?.username === "string" ? req.body.username : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const expectedUsername = process.env.ADMIN_USERNAME || "";
    const passwordHash = process.env.ADMIN_PASSWORD_HASH || "";
    const actualUser = Buffer.from(username);
    const expectedUser = Buffer.from(expectedUsername);
    const usernameOk = actualUser.length === expectedUser.length && timingSafeEqual(actualUser, expectedUser);
    const passwordOk = password.length > 0 && password.length <= 256 && passwordHash.length > 0 && passwordMatches(password, passwordHash);
    if (!usernameOk || !passwordOk) {
      const next = current && current.resetAt > now ? current : { count: 0, resetAt: now + 15 * 60 * 1000 };
      next.count += 1; attempts.set(ip, next);
      res.status(401).json({ error: "Tài khoản hoặc mật khẩu không chính xác." });
      return;
    }
    attempts.delete(ip);
    try {
      const token = await sdk.signSession({ openId: ADMIN_SESSION_OPEN_ID, appId: "sanddesk-admin", name: "Administrator" }, { expiresInMs: ADMIN_SESSION_MS });
      res.cookie(COOKIE_NAME, token, { ...getSessionCookieOptions(req), maxAge: ADMIN_SESSION_MS });
      res.set("Cache-Control", "no-store").json({ success: true });
    } catch (error) {
      console.error("[AdminAuth] Session creation failed:", error instanceof Error ? error.message : "unknown error");
      res.status(503).json({ error: "Máy chủ chưa cấu hình khóa phiên quản trị." });
    }
  });
  registerOAuthRoutes(app);
  registerRegistrationRoutes(app);
  app.use("/api/trpc", createExpressMiddleware({ router: appRouter, createContext }));
  if (process.env.NODE_ENV === "development") await setupVite(app, server);
  else serveStatic(app);
  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}
startServer().catch(error => { console.error(error); process.exit(1); });
