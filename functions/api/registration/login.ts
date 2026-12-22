import { createMemberSession, noStore, sessionCookie, verifyPassword, type RegistrationEnv } from "../../_shared/d1-registration";
interface Env extends RegistrationEnv {}
export const onRequestPost: PagesFunction<Env> = async ({request,env}) => {
  if(!env.SANDDESK_DB||!env.ADMIN_SESSION_SECRET||!env.MANUS_PROJECT_ID)return noStore({error:"D1 member authentication is not fully configured."},503);
  let body:any; try{body=await request.json()}catch{return noStore({error:"Dữ liệu đăng nhập không hợp lệ."},400)}
  const email=typeof body.email==="string"?body.email.trim().toLowerCase():"",password=typeof body.password==="string"?body.password:"";
  if(!email||!password||password.length>128)return noStore({error:"Email hoặc mật khẩu không hợp lệ."},400);
  const user=await env.SANDDESK_DB.prepare("SELECT id,openId,name,email,passwordHash,role FROM users WHERE lower(email)=? LIMIT 1").bind(email).first<any>();
  if(!user||user.role!=="user"||!user.passwordHash||!(await verifyPassword(password,user.passwordHash)))return noStore({error:"Email hoặc mật khẩu không chính xác."},401);
  const token=await createMemberSession(user.openId,user.name||"",env.ADMIN_SESSION_SECRET,env.MANUS_PROJECT_ID);
  await env.SANDDESK_DB.prepare("UPDATE users SET lastSignedIn=datetime('now'),updatedAt=datetime('now') WHERE id=?").bind(user.id).run();
  return noStore({success:true},200,{"Set-Cookie":sessionCookie(token)});
};