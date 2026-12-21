import { useState, type FormEvent } from "react";
import { useLocation } from "wouter";
import { ShieldCheck } from "lucide-react";
import "./Login.css";

export default function Register() {
  const [, setLocation] = useLocation();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    if (password !== confirm) { setError("Mật khẩu xác nhận không khớp."); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/registration/request", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ name, email, password }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Không thể gửi yêu cầu đăng ký.");
      setSubmitted(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể gửi yêu cầu đăng ký.");
    } finally { setBusy(false); }
  };

  return <main className="ope-login"><div className="ope-login-inner">
    <header className="ope-login-heading"><div className="ope-login-mark">S</div><div className="ope-login-brand">SANDDESK OS · ACCOUNT ACCESS</div><h1>{submitted ? "Đang chờ phê duyệt" : "Tạo tài khoản"}</h1><p>{submitted ? "Yêu cầu đăng ký đã được gửi đến Admin." : "Tài khoản mới cần Admin phê duyệt qua email."}</p></header>
    {submitted ? <section className="ope-register-result"><ShieldCheck size={24}/><p>Yêu cầu của bạn đang ở trạng thái <b>Pending approval</b>. Chưa thể đăng nhập cho đến khi một Admin phê duyệt.</p><button className="ope-submit" onClick={() => setLocation("/account/login")}>ĐẾN ĐĂNG NHẬP</button></section> :
      <form className="ope-login-form" onSubmit={submit}>
        <label htmlFor="reg-name">Họ và tên</label><input id="reg-name" autoComplete="name" value={name} onChange={e=>setName(e.target.value)} required minLength={2} maxLength={120} placeholder="Tên hiển thị"/>
        <label htmlFor="reg-email">Email</label><input id="reg-email" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required maxLength={320} placeholder="you@example.com"/>
        <label htmlFor="reg-password">Mật khẩu</label><input id="reg-password" type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={10} maxLength={128} placeholder="Ít nhất 10 ký tự"/>
        <label htmlFor="reg-confirm">Xác nhận mật khẩu</label><input id="reg-confirm" type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} required minLength={10} maxLength={128} placeholder="Nhập lại mật khẩu"/>
        {error && <p className="ope-login-error" role="alert">{error}</p>}
        <button className="ope-submit" type="submit" disabled={busy || !name.trim() || !email.trim() || password.length<10 || !confirm}>{busy ? "ĐANG GỬI YÊU CẦU…" : "GỬI YÊU CẦU ĐĂNG KÝ"}</button>
        <p className="ope-login-register">Đã có tài khoản? <button type="button" onClick={()=>setLocation("/account/login")}>Đăng nhập</button></p>
      </form>}
    <div className="ope-login-notice"><ShieldCheck size={14}/><span>Mật khẩu được băm trước khi lưu. Không gửi mật khẩu qua email. Admin sẽ nhận liên kết phê duyệt riêng.</span></div>
  </div></main>;
}
