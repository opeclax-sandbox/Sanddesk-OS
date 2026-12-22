import { hashPassword, noStore, type RegistrationEnv } from "../../_shared/d1-registration";
interface Env extends RegistrationEnv {}
export const onRequestPost: PagesFunction<Env> = async ({request,env}) => {
  if(!env.SANDDESK_DB)return noStore({error:"D1 is unavailable."},503);
  let body:any;try{body=await request.json()}catch{return noStore({error:"Dữ liệu đăng ký không hợp lệ."},400)}
  const name=typeof body.name==="string"?body.name.trim():"",email=typeof body.email==="string"?body.email.trim().toLowerCase():"",password=typeof body.password==="string"?body.password:"";
  if(name.length<2||name.length>120||!/^\\S+@\\S+\\.\\S+$/.test(email)||email.length>320||password.length<6||password.length>128)return noStore({error:"Thông tin đăng ký không hợp lệ."},400);
  const existing=await env.SANDDESK_DB.prepare("SELECT id FROM users WHERE lower(email)=? LIMIT 1").bind(email).first();
  if(existing)return noStore({error:"Email này đã có tài khoản."},409);
  const pending=await env.SANDDESK_DB.prepare("SELECT id FROM registrationRequests WHERE lower(email)=? AND status='pending' AND expiresAt>datetime('now') LIMIT 1").bind(email).first();
  if(pending)return noStore({error:"Email này đã có yêu cầu chờ phê duyệt."},409);
  const id=crypto.randomUUID(),passwordHash=await hashPassword(password);
  await env.SANDDESK_DB.prepare("INSERT INTO registrationRequests (id,name,email,passwordHash,status,expiresAt) VALUES (?,?,?,?,'pending',datetime('now','+7 days'))").bind(id,name,email,passwordHash).run();
  return noStore({success:true,status:"pending",message:"Yêu cầu đã được lưu. Tài khoản chỉ hoạt động sau khi Admin phê duyệt."},201);
};