import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { connect as tlsConnect, type TLSSocket } from "node:tls";
import { and, eq, gt, isNull } from "drizzle-orm";
import type { Express, Request, Response } from "express";
import { getDb } from "./db";
import { registrationApprovalTokens, registrationRequests, users } from "../drizzle/schema";
import { sdk } from "./_core/sdk";
import { getSessionCookieOptions } from "./_core/cookies";
import { COOKIE_NAME } from "@shared/const";

const ADMIN_RECIPIENTS = [
  "Huynhthuongg2505@gmail.com",
  "wwwihost0@gmail.com",
  "Nvht05072002@gmail.com",
] as const;
const SENDER = "wwwihost0@gmail.com";
const TOKEN_TTL_MS = 48 * 60 * 60 * 1000;
const attempts = new Map<string, { count: number; resetAt: number }>();

function passwordHash(password: string): string {
  const salt = randomBytes(16);
  const derived = scryptSync(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${derived.toString("hex")}`;
}

function verifyPassword(password: string, encoded: string): boolean {
  const [kind, saltHex, hashHex] = encoded.split("$");
  if (kind !== "scrypt" || !/^[a-f0-9]{32}$/i.test(saltHex ?? "") || !/^[a-f0-9]{128}$/i.test(hashHex ?? "")) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(password, Buffer.from(saltHex, "hex"), 64);
  return timingSafeEqual(actual, expected);
}

function digest(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function readSmtpReply(socket: TLSSocket): Promise<string> {
  return new Promise((resolve, reject) => {
    let buffer = "";
    const cleanup = () => { socket.off("data", onData); socket.off("error", onError); socket.off("close", onClose); };
    const onData = (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      const lines = buffer.split("\r\n").filter(Boolean);
      const last = lines[lines.length - 1] || "";
      if (/^\d{3} /.test(last)) { cleanup(); resolve(buffer); }
    };
    const onError = (error: Error) => { cleanup(); reject(error); };
    const onClose = () => { cleanup(); reject(new Error("Gmail SMTP connection closed")); };
    socket.on("data", onData); socket.once("error", onError); socket.once("close", onClose);
  });
}

async function smtpCommand(socket: TLSSocket, command: string, expected: number[]): Promise<string> {
  const replyPromise = readSmtpReply(socket);
  socket.write(command + "\r\n");
  const reply = await replyPromise;
  const code = Number(reply.slice(0, 3));
  if (!expected.includes(code)) throw new Error("Gmail SMTP rejected command (" + code + ")");
  return reply;
}

function base64Lines(value: string): string {
  return Buffer.from(value, "utf8").toString("base64").match(/.{1,76}/g)?.join("\r\n") || "";
}

async function sendGmailMessage(to: string, subject: string, textBody: string, htmlBody: string): Promise<void> {
  const appPassword = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s/g, "");
  if (!appPassword) throw new Error("GMAIL_APP_PASSWORD is not configured");
  const socket = tlsConnect({ host: "smtp.gmail.com", port: 465, servername: "smtp.gmail.com", rejectUnauthorized: true });
  socket.setTimeout(20_000, () => socket.destroy(new Error("Gmail SMTP timed out")));
  try {
    await new Promise<void>((resolve, reject) => {
      socket.once("secureConnect", resolve);
      socket.once("error", reject);
    });
    const greeting = await readSmtpReply(socket);
    if (!greeting.startsWith("220")) throw new Error("Gmail SMTP greeting failed");
    await smtpCommand(socket, "EHLO sanddesk-os", [250]);
    await smtpCommand(socket, "AUTH LOGIN", [334]);
    await smtpCommand(socket, Buffer.from(SENDER).toString("base64"), [334]);
    await smtpCommand(socket, Buffer.from(appPassword).toString("base64"), [235]);
    await smtpCommand(socket, "MAIL FROM:<" + SENDER + ">", [250]);
    await smtpCommand(socket, "RCPT TO:<" + to + ">", [250, 251]);
    await smtpCommand(socket, "DATA", [354]);
    const boundary = "sanddesk_" + randomBytes(12).toString("hex");
    const encodedSubject = "=?UTF-8?B?" + Buffer.from(subject, "utf8").toString("base64") + "?=";
    const message = [
      "From: Sanddesk OS <" + SENDER + ">",
      "To: <" + to + ">",
      "Subject: " + encodedSubject,
      "MIME-Version: 1.0",
      'Content-Type: multipart/alternative; boundary="' + boundary + '"',
      "",
      "--" + boundary,
      'Content-Type: text/plain; charset="UTF-8"',
      "Content-Transfer-Encoding: base64",
      "",
      base64Lines(textBody),
      "--" + boundary,
      'Content-Type: text/html; charset="UTF-8"',
      "Content-Transfer-Encoding: base64",
      "",
      base64Lines(htmlBody),
      "--" + boundary + "--",
      "",
    ].join("\r\n").replace(/\r?\n\.\r?\n/g, "\r\n..\r\n");
    const replyPromise = readSmtpReply(socket);
    socket.write(message + "\r\n.\r\n");
    const dataReply = await replyPromise;
    if (!dataReply.startsWith("250")) throw new Error("Gmail SMTP did not accept the message");
    await smtpCommand(socket, "QUIT", [221]);
  } finally {
    socket.end();
  }
}

function getMailer() {
  return {
    sendMail: (message: { to: string; subject: string; text: string; html: string }) =>
      sendGmailMessage(message.to, message.subject, message.text, message.html),
  };
}

function publicBaseUrl(req: Request): string {
  const configured = process.env.PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  if (process.env.NODE_ENV === "production") throw new Error("PUBLIC_APP_URL is not configured");
  return `${req.protocol}://${req.get("host")}`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

function rateLimited(key: string): boolean {
  const now = Date.now();
  const current = attempts.get(key);
  if (!current || current.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + 15 * 60_000 });
    return false;
  }
  current.count += 1;
  return current.count > 5;
}

function htmlPage(title: string, message: string, ok: boolean): string {
  return `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><body style="margin:0;background:#050505;color:#eee;font:15px system-ui;min-height:100vh;display:grid;place-items:center"><main style="width:min(520px,calc(100% - 40px));border:1px solid #333;padding:28px;box-sizing:border-box"><div style="font-size:10px;letter-spacing:.2em;color:#999">SANDDESK OS · REGISTRATION</div><h1 style="font-size:22px;margin:22px 0 10px">${title}</h1><p style="color:#aaa;line-height:1.6">${message}</p><div style="margin-top:24px;color:${ok ? "#b7e3c0" : "#ffaaaa"};font-size:12px">${ok ? "REQUEST PROCESSED" : "ACTION NOT COMPLETED"}</div></main></body></html>`;
}

async function sendAdminRequest(req: Request, name: string, email: string, tokens: Array<{ email: string; token: string }>) {
  const base = publicBaseUrl(req);
  const mailer = getMailer();
  await Promise.all(tokens.map(({ email: recipient, token }) => {
    const approve = `${base}/api/registration/decision?token=${encodeURIComponent(token)}&action=approve`;
    const reject = `${base}/api/registration/decision?token=${encodeURIComponent(token)}&action=reject`;
    return mailer.sendMail({
      from: `Sanddesk OS <${SENDER}>`,
      to: recipient,
      subject: "Sanddesk OS — yêu cầu đăng ký cần phê duyệt",
      text: `Có yêu cầu đăng ký mới.\nTên: ${name}\nEmail: ${email}\n\nDuyệt: ${approve}\nTừ chối: ${reject}\n\nLiên kết hết hạn sau 48 giờ. Quyết định đầu tiên có hiệu lực.`,
      html: `<div style="font:14px Arial;color:#222"><h2>Yêu cầu đăng ký Sanddesk OS</h2><p><b>Tên:</b> ${escapeHtml(name)}</p><p><b>Email:</b> ${escapeHtml(email)}</p><p><a href="${approve}" style="display:inline-block;padding:12px 18px;background:#111;color:#fff;text-decoration:none">DUYỆT ĐĂNG KÝ</a> <a href="${reject}" style="display:inline-block;padding:12px 18px;border:1px solid #111;color:#111;text-decoration:none">TỪ CHỐI</a></p><p>Liên kết hết hạn sau 48 giờ. Quyết định đầu tiên có hiệu lực và vô hiệu hóa các liên kết còn lại.</p></div>`,
    });
  }));
}

async function sendApplicantResult(email: string, name: string, approved: boolean) {
  const mailer = getMailer();
  await mailer.sendMail({
    from: `Sanddesk OS <${SENDER}>`,
    to: email,
    subject: approved ? "Sanddesk OS — tài khoản đã được duyệt" : "Sanddesk OS — kết quả đăng ký",
    text: approved
      ? `Xin chào ${name}, yêu cầu đăng ký của bạn đã được duyệt. Bạn có thể đăng nhập bằng email và mật khẩu đã đăng ký tại ${process.env.PUBLIC_APP_URL || ""}/account/login.`
      : `Xin chào ${name}, yêu cầu đăng ký Sanddesk OS của bạn đã bị từ chối.`,
    html: approved
      ? `<div style="font:14px Arial;color:#222"><h2>Sanddesk OS</h2><p>Xin chào ${escapeHtml(name)}, yêu cầu đăng ký của bạn đã được duyệt.</p><p><a href="${escapeHtml((process.env.PUBLIC_APP_URL || "").replace(/\\/$/, "") + "/account/login")}">Đăng nhập vào Sanddesk OS</a></p></div>`
      : `<div style="font:14px Arial;color:#222"><h2>Sanddesk OS</h2><p>Xin chào ${escapeHtml(name)}, yêu cầu đăng ký của bạn đã bị từ chối.</p></div>`,
  });
}

export function registerRegistrationRoutes(app: Express) {
  app.post("/api/registration/request", async (req: Request, res: Response) => {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const ip = req.ip || "unknown";
    if (rateLimited(ip) || rateLimited(email || ip)) {
      res.status(429).json({ error: "Quá nhiều yêu cầu. Vui lòng thử lại sau 15 phút." }); return;
    }
    if (name.length < 2 || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320 || password.length < 10 || password.length > 128) {
      res.status(400).json({ error: "Thông tin không hợp lệ. Mật khẩu phải có ít nhất 10 ký tự." }); return;
    }
    const db = await getDb();
    if (!db) { res.status(503).json({ error: "Cơ sở dữ liệu chưa sẵn sàng." }); return; }
    try {
      const existingUser = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
      const pending = await db.select({ id: registrationRequests.id }).from(registrationRequests)
        .where(and(eq(registrationRequests.email, email), eq(registrationRequests.status, "pending"), gt(registrationRequests.expiresAt, new Date()))).limit(1);
      if (existingUser.length || pending.length) {
        res.status(409).json({ error: "Email đã tồn tại hoặc đang chờ phê duyệt." }); return;
      }
      const requestId = randomUUID();
      const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
      const tokenRows = ADMIN_RECIPIENTS.map(adminEmail => ({ email: adminEmail, token: randomBytes(32).toString("base64url") }));
      await db.transaction(async tx => {
        await tx.insert(registrationRequests).values({
          id: requestId, name, email, passwordHash: passwordHash(password),
          status: "pending", expiresAt,
        });
        await tx.insert(registrationApprovalTokens).values(tokenRows.map(({ email: adminEmail, token }) => ({
          id: randomUUID(), requestId, adminEmail, tokenHash: digest(token), expiresAt,
        })));
      });
      try {
        await sendAdminRequest(req, name, email, tokenRows);
      } catch (mailError) {
        await db.delete(registrationApprovalTokens).where(eq(registrationApprovalTokens.requestId, requestId));
        await db.delete(registrationRequests).where(eq(registrationRequests.id, requestId));
        console.error("[Registration] Admin email delivery failed:", mailError instanceof Error ? mailError.message : "unknown");
        res.status(503).json({ error: "Không gửi được email cho Admin. Vui lòng thử lại sau khi cấu hình Gmail." }); return;
      }
      res.status(202).set("Cache-Control", "no-store").json({ success: true, status: "pending", message: "Yêu cầu đã được gửi. Tài khoản chỉ hoạt động sau khi Admin phê duyệt." });
    } catch (error) {
      console.error("[Registration] Request failed:", error instanceof Error ? error.message : "unknown");
      res.status(500).json({ error: "Không thể tạo yêu cầu đăng ký." });
    }
  });

  app.get("/api/registration/decision", async (req: Request, res: Response) => {
    const token = typeof req.query.token === "string" ? req.query.token : "";
    const action = req.query.action === "approve" ? "approve" : req.query.action === "reject" ? "reject" : "";
    if (!token || token.length > 128 || !action) {
      res.status(400).type("html").send(htmlPage("Liên kết không hợp lệ", "Liên kết phê duyệt không hợp lệ.", false)); return;
    }
    const db = await getDb();
    if (!db) { res.status(503).type("html").send(htmlPage("Máy chủ chưa sẵn sàng", "Cơ sở dữ liệu tạm thời không khả dụng.", false)); return; }
    const [approval] = await db.select({ id: registrationApprovalTokens.id }).from(registrationApprovalTokens)
      .where(and(eq(registrationApprovalTokens.tokenHash, digest(token)), isNull(registrationApprovalTokens.usedAt), gt(registrationApprovalTokens.expiresAt, new Date()))).limit(1);
    if (!approval) { res.status(410).type("html").send(htmlPage("Liên kết đã hết hiệu lực", "Liên kết đã được sử dụng, hết hạn hoặc không hợp lệ.", false)); return; }
    const verb = action === "approve" ? "DUYỆT ĐĂNG KÝ" : "XÁC NHẬN TỪ CHỐI";
    res.set("Cache-Control", "no-store").type("html").send(`<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Xác nhận ${verb}</title><body style="margin:0;background:#050505;color:#eee;font:15px system-ui;min-height:100vh;display:grid;place-items:center"><main style="width:min(520px,calc(100% - 40px));border:1px solid #333;padding:28px;box-sizing:border-box"><div style="font-size:10px;letter-spacing:.2em;color:#999">SANDDESK OS · ADMIN APPROVAL</div><h1 style="font-size:22px;margin:22px 0 10px">Xác nhận quyết định</h1><p style="color:#aaa;line-height:1.6">Bạn đang chọn ${action === "approve" ? "phê duyệt" : "từ chối"} yêu cầu đăng ký này. Chỉ thao tác xác nhận bên dưới mới ghi nhận quyết định.</p><form method="post" action="/api/registration/decision"><input type="hidden" name="token" value="${escapeHtml(token)}"><input type="hidden" name="action" value="${action}"><button type="submit" style="width:100%;padding:14px;background:#eee;color:#050505;border:0;font-weight:700">${verb}</button></form><p style="color:#777;font-size:11px;margin-top:18px">Liên kết hết hạn sau 48 giờ. Admin đầu tiên xác nhận sẽ quyết định yêu cầu.</p></main></body></html>`);
  });

  app.post("/api/registration/decision", async (req: Request, res: Response) => {
    const token = typeof req.body?.token === "string" ? req.body.token : "";
    const action = req.body?.action === "approve" ? "approve" : req.body?.action === "reject" ? "reject" : "";
    if (!token || token.length > 128 || !action) {
      res.status(400).type("html").send(htmlPage("Liên kết không hợp lệ", "Liên kết phê duyệt không hợp lệ.", false)); return;
    }
    const db = await getDb();
    if (!db) { res.status(503).type("html").send(htmlPage("Máy chủ chưa sẵn sàng", "Cơ sở dữ liệu tạm thời không khả dụng.", false)); return; }
    try {
      const [approval] = await db.select().from(registrationApprovalTokens)
        .where(and(eq(registrationApprovalTokens.tokenHash, digest(token)), isNull(registrationApprovalTokens.usedAt), gt(registrationApprovalTokens.expiresAt, new Date()))).limit(1);
      if (!approval) { res.status(410).type("html").send(htmlPage("Liên kết đã hết hiệu lực", "Liên kết đã được sử dụng, hết hạn hoặc không hợp lệ.", false)); return; }
      const [request] = await db.select().from(registrationRequests).where(eq(registrationRequests.id, approval.requestId)).limit(1);
      if (!request || request.status !== "pending" || request.expiresAt <= new Date()) {
        res.status(410).type("html").send(htmlPage("Yêu cầu không còn chờ duyệt", "Một Admin khác có thể đã quyết định hoặc yêu cầu đã hết hạn.", false)); return;
      }
      await db.transaction(async tx => {
        const [locked] = await tx.select().from(registrationRequests).where(eq(registrationRequests.id, request.id)).for("update").limit(1);
        if (!locked || locked.status !== "pending" || locked.expiresAt <= new Date()) throw new Error("REQUEST_ALREADY_DECIDED");
        const decidedAt = new Date();
        await tx.update(registrationRequests).set({
          status: action === "approve" ? "approved" : "rejected",
          decidedAt,
          decidedBy: approval.adminEmail,
        }).where(and(eq(registrationRequests.id, request.id), eq(registrationRequests.status, "pending")));
        await tx.update(registrationApprovalTokens).set({ usedAt: decidedAt })
          .where(and(eq(registrationApprovalTokens.requestId, request.id), isNull(registrationApprovalTokens.usedAt)));
        if (action === "approve") {
          const existing = await tx.select({ id: users.id }).from(users).where(eq(users.email, request.email)).limit(1);
          if (existing.length) throw new Error("EMAIL_ALREADY_REGISTERED");
          await tx.insert(users).values({
            openId: `local_${randomUUID()}`,
            name: request.name,
            email: request.email,
            loginMethod: "email-password",
            passwordHash: request.passwordHash || (() => { throw new Error("MISSING_PASSWORD_HASH"); })(),
            role: "user",
          });
        }
        await tx.update(registrationRequests).set({ passwordHash: null }).where(eq(registrationRequests.id, request.id));
      });
      let notice = action === "approve" ? "Tài khoản đã được tạo. " : "Yêu cầu đã bị từ chối. ";
      try { await sendApplicantResult(request.email, request.name, action === "approve"); }
      catch (mailError) {
        console.error("[Registration] Applicant result email failed:", mailError instanceof Error ? mailError.message : "unknown");
        notice += "Không gửi được email kết quả cho người đăng ký.";
      }
      res.status(200).type("html").send(htmlPage(action === "approve" ? "Đã duyệt đăng ký" : "Đã từ chối đăng ký", notice, true));
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message === "REQUEST_ALREADY_DECIDED" || message === "EMAIL_ALREADY_REGISTERED") {
        res.status(409).type("html").send(htmlPage("Yêu cầu đã được xử lý", "Một quyết định khác đã được ghi nhận hoặc email đã được đăng ký.", false)); return;
      }
      console.error("[Registration] Decision failed:", message || "unknown");
      res.status(500).type("html").send(htmlPage("Không thể xử lý", "Máy chủ không thể hoàn tất quyết định. Vui lòng liên hệ quản trị viên.", false));
    }
  });

  app.get("/api/registration/me", async (req: Request, res: Response) => {
    try {
      const user = await sdk.authenticateRequest(req);
      if (user.role !== "user" || user.loginMethod !== "email-password") {
        res.status(403).json({ error: "Member account required" }); return;
      }
      res.set("Cache-Control", "no-store").json({ name: user.name, email: user.email });
    } catch {
      res.status(401).json({ error: "Unauthorized" });
    }
  });

  app.post("/api/registration/logout", (_req: Request, res: Response) => {
    res.clearCookie(COOKIE_NAME, { ...getSessionCookieOptions(_req), maxAge: 0 });
    res.set("Cache-Control", "no-store").json({ success: true });
  });

  app.post("/api/registration/login", async (req: Request, res: Response) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const ip = req.ip || "unknown";
    if (rateLimited(`login:${ip}`)) { res.status(429).json({ error: "Quá nhiều lần thử đăng nhập." }); return; }
    const db = await getDb();
    if (!db) { res.status(503).json({ error: "Cơ sở dữ liệu chưa sẵn sàng." }); return; }
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!user?.passwordHash || !password || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: "Email hoặc mật khẩu không chính xác." }); return;
    }
    try {
      const token = await sdk.createSessionToken(user.openId, { name: user.name || "" });
      res.cookie(COOKIE_NAME, token, { ...getSessionCookieOptions(req), maxAge: 8 * 60 * 60 * 1000 });
      await db.update(users).set({ lastSignedIn: new Date() }).where(eq(users.id, user.id));
      res.set("Cache-Control", "no-store").json({ success: true, role: user.role });
    } catch (error) {
      console.error("[Registration] Local session failed:", error instanceof Error ? error.message : "unknown");
      res.status(503).json({ error: "Không thể tạo phiên đăng nhập." });
    }
  });
}
