import { useState, type FormEvent } from "react";
import { ArrowLeft, Eye, EyeOff, Github, LockKeyhole } from "lucide-react";
import { useLocation } from "wouter";
import "./Login.css";

export default function Login() {
  const [, setLocation] = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Authentication endpoints are intentionally not simulated. Keep credentials
    // in the browser only until the branded auth service is configured.
  };

  return (
    <main className="ope-login">
      <div className="ope-login-inner">
        <button className="ope-back" type="button" onClick={() => setLocation("/")} aria-label="Quay lại">
          <ArrowLeft size={20} />
        </button>

        <header className="ope-login-heading">
          <div className="ope-login-mark" aria-label="OPECLAX logo">O</div>
          <div className="ope-login-brand">OPECLAX</div>
          <h1>Đăng nhập tài khoản</h1>
          <p>Truy cập không gian làm việc của bạn</p>
        </header>

        <form className="ope-login-form" onSubmit={submit}>
          <label htmlFor="ope-email">Email / Gmail</label>
          <input
            id="ope-email"
            type="email"
            autoComplete="username"
            placeholder="nhap_gmail@gmail.com"
            value={email}
            onChange={event => setEmail(event.target.value)}
          />

          <label htmlFor="ope-password">Mật khẩu</label>
          <div className="ope-password-field">
            <input
              id="ope-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Nhập mật khẩu"
              value={password}
              onChange={event => setPassword(event.target.value)}
            />
            <button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}>
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          <div className="ope-login-options">
            <label className="ope-remember"><input type="checkbox" disabled /> <span>Ghi nhớ</span></label>
            <button type="button" disabled>Quên mật khẩu?</button>
          </div>

          <button className="ope-submit" type="submit" disabled={!email || !password}>
            ĐĂNG NHẬP
          </button>
        </form>

        <div className="ope-login-divider"><span /> <small>HOẶC TIẾP TỤC VỚI</small> <span /></div>

        <div className="ope-login-providers">
          <button type="button" disabled><b className="ope-google-mark">G</b>Tiếp tục với Google</button>
          <button type="button" disabled><Github size={19} />Tiếp tục với GitHub</button>
        </div>

        <div className="ope-login-register">
          Chưa có tài khoản? <button type="button" disabled>Đăng ký</button>
        </div>

        <div className="ope-login-notice" role="status">
          <LockKeyhole size={14} />
          <span>Máy chủ xác thực đang được cấu hình. Chưa gửi hoặc lưu thông tin đăng nhập.</span>
        </div>
      </div>
    </main>
  );
}
