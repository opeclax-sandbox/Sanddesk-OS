import { spawn } from "node-pty";
import { WebSocketServer } from "ws";
import { randomUUID } from "node:crypto";

// Optional runtime: do not import this file from the default WebDev server.
// Enable only in a dedicated Linux host with Docker and explicit consent.
const PORT = Number(process.env.OPENCLAW_TERMINAL_PORT || 4317);
const IMAGE = process.env.OPENCLAW_TERMINAL_IMAGE || "openclaw-sandbox:latest";
const wss = new WebSocketServer({ port: PORT, path: "/terminal" });

wss.on("connection", (socket, request) => {
  const user = new URL(request.url, `http://${request.headers.host}`).searchParams.get("user") || "guest";
  const safeUser = user.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || "guest";
  const containerName = `openclaw_${safeUser}_${randomUUID().slice(0, 8)}`;
  const pty = spawn("docker", ["run", "--rm", "-it", "--name", containerName, "--cpus=1", "--memory=512m", "--pids-limit=256", "--network=none", IMAGE, "/bin/bash"], { name: "xterm-256color", cols: 80, rows: 24, cwd: process.env.HOME, env: process.env });
  pty.onData((data) => { if (socket.readyState === 1) socket.send(JSON.stringify({ type: "output", data })); });
  socket.on("message", (raw) => {
    try {
      const message = JSON.parse(raw.toString());
      if (message.type === "input" && typeof message.data === "string" && message.data.length < 4096) pty.write(message.data);
      if (message.type === "resize" && Number.isInteger(message.cols) && Number.isInteger(message.rows)) pty.resize(Math.min(240, Math.max(20, message.cols)), Math.min(100, Math.max(5, message.rows)));
    } catch { socket.send(JSON.stringify({ type: "error", message: "Invalid terminal message" })); }
  });
  socket.on("close", () => pty.kill());
  pty.onExit(() => { if (socket.readyState === 1) socket.close(); });
});

console.log(`OpenClaw real terminal runtime listening on ws://localhost:${PORT}/terminal`);
