import { useState, type FormEvent } from "react";
import { useLocation } from "wouter";
import { ShieldCheck } from "lucide-react";
import "./Login.css";

export default function AccountLogin() {
  const [, setLocation] = useLocation();
  const [email,setEmail]=useState(""); const [password,setPassword]=useState("");
  const [error,setError]=useState(""); const [busy,setBusy]=useState(false);
  const submit=async(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault(); if(busy)return; setBusy(true); setError("");
    try {
      const response=await fetch("/api/registration/login",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"include",body:JSON.stringify({email,password})});
      const result=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(result.error||"Đăng nhập không thành công.");
      setLocation("/account");
    } catch(cause){setError(cause instanceof Error?cause.message:"Không thể đăng nhập.");}
    finally{setBusy(false);}
  };
  return <main className="ope-login"><div className="ope-login-inner">
    <header className="ope-login-heading"><div className="ope-login-mark">S</div><div className="ope-login-brand">SANDDESK OS · MEMBER ACCESS</div><h1>Đăng nhập</h1><p>Dành cho tài khoản đã được Admin phê duyệt.</p></header>
    <form className="ope-login-form" onSubmit={submit}>
      <label htmlFor="member-email">Email</label><input id="member-email" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required/>
      <label htmlFor="member-password">Mật khẩu</label><input id="member-password" type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required maxLength={128}/>
      {error&&<p className="ope-login-error" role="alert">{error}</p>}
      <button className="ope-submit" type="submit" disabled={busy||!email.trim()||!password}>{busy?"ĐANG XÁC THỰC…":"ĐĂNG NHẬP"}</button>
    </form>
    <p className="ope-login-register">Chưa có tài khoản? <button onClick={()=>setLocation("/register")}>Đăng ký</button></p>
    <div className="ope-login-notice"><ShieldCheck size={14}/><span>Chỉ tài khoản đã được Admin phê duyệt mới có thể đăng nhập.</span></div>
  </div></main>;
}
