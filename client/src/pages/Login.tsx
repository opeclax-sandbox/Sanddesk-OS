import { useState, type FormEvent } from "react";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import { useLocation } from "wouter";
import "./Login.css";

export default function Login() {
  const [, setLocation] = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ username, password }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Đăng nhập không thành công.");
      const session = await fetch("/api/admin/me", { credentials: "include", cache: "no-store" });
      if (!session.ok) throw new Error("Phiên quản trị chưa được xác thực.");
      setLocation("/");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể đăng nhập.");
    } finally { setBusy(false); }
  };

  return <main className="ope-login"><div className="ope-login-inner">
    <header className="ope-login-heading"><div className="ope-login-mark" aria-label="Sanddesk logo">S</div><div className="ope-login-brand">SANDDESK OS · CONTROL CENTER</div><h1>Admin sign in</h1><p>Đăng nhập quản trị hệ sinh thái</p></header>
    <form className="ope-login-form" onSubmit={submit}>
      <label htmlFor="ope-username">Tài khoản quản trị</label>
      <input id="ope-username" type="text" autoComplete="username" placeholder="admin" value={username} onChange={event => setUsername(event.target.value)} required maxLength={64} />
      <label htmlFor="ope-password">Mật khẩu</label>
      <div className="ope-password-field"><input id="ope-password" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="Nhập mật khẩu quản trị" value={password} onChange={event => setPassword(event.target.value)} required maxLength={256} /><button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>
      {error && <p className="ope-login-error" role="alert">{error}</p>}
      <button className="ope-submit" type="submit" disabled={busy || !username.trim() || !password}>{busy ? "ĐANG XÁC THỰC…" : "ĐĂNG NHẬP ADMIN"}</button>
    </form>
    <p className="ope-login-register">Cần tài khoản thành viên? <button type="button" onClick={() => setLocation("/register")}>Đăng ký tại đây</button></p>
    <div className="ope-login-notice" role="status"><ShieldCheck size={14} /><span>Phiên quản trị được xác thực phía Cloudflare. Thông tin đăng nhập không nằm trong mã nguồn.</span></div>
  </div></main>;
}
