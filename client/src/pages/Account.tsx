import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { ShieldCheck } from "lucide-react";
import "./Login.css";

export default function Account() {
  const [,setLocation]=useLocation();
  const [state,setState]=useState<{name:string|null;email:string|null}|null>(null);
  const [error,setError]=useState("");
  useEffect(()=>{let active=true;fetch("/api/registration/me",{credentials:"include",cache:"no-store"}).then(r=>r.ok?r.json():Promise.reject(new Error("unauthorized"))).then(v=>{if(active)setState(v)}).catch(()=>{if(active)setError("Phiên đăng nhập không hợp lệ.");});return()=>{active=false}},[]);
  const logout=async()=>{await fetch("/api/registration/logout",{method:"POST",credentials:"include"}).catch(()=>{});setLocation("/account/login")};
  return <main className="ope-login"><div className="ope-login-inner"><header className="ope-login-heading"><div className="ope-login-mark">S</div><div className="ope-login-brand">SANDDESK OS · MEMBER</div><h1>Tài khoản</h1><p>Trạng thái truy cập thành viên</p></header>{state?<section className="ope-register-result"><ShieldCheck size={24}/><p><b>{state.name||"Thành viên"}</b></p><p>{state.email}</p><p>Tài khoản đã được Admin phê duyệt.</p><button className="ope-submit" onClick={logout}>ĐĂNG XUẤT</button></section>:<p className="ope-login-error">{error||"ĐANG KIỂM TRA PHIÊN…"}</p>}</div></main>;
}
