import { noStore, type RegistrationEnv } from "../../_shared/d1-registration";
import { getCookie, verifyAdminCookie } from "../../_shared/admin-auth";
interface Env extends RegistrationEnv {}
export const onRequestGet: PagesFunction<Env> = async ({request,env}) => {
  if(!env.SANDDESK_DB||!env.ADMIN_SESSION_SECRET)return noStore({error:"D1 approval service is unavailable."},503);
  if(!(await verifyAdminCookie(getCookie(request),env.ADMIN_SESSION_SECRET)))return noStore({error:"Unauthorized."},401);
  const rows=await env.SANDDESK_DB.prepare("SELECT id,name,email,status,createdAt,expiresAt FROM registrationRequests WHERE status='pending' AND expiresAt>datetime('now') ORDER BY createdAt ASC LIMIT 100").all();
  return noStore({requests:rows.results||[]});
};
export const onRequestPost: PagesFunction<Env> = async ({request,env}) => {
  if(!env.SANDDESK_DB||!env.ADMIN_SESSION_SECRET)return noStore({error:"D1 approval service is unavailable."},503);
  if(!(await verifyAdminCookie(getCookie(request),env.ADMIN_SESSION_SECRET)))return noStore({error:"Unauthorized."},401);
  let body:any;try{body=await request.json()}catch{return noStore({error:"Invalid request."},400)}
  const id=typeof body.id==="string"?body.id:"",decision=body.decision;
  if(!id||!["approved","rejected"].includes(decision))return noStore({error:"Yêu cầu phê duyệt không hợp lệ."},400);
  const requestRow=await env.SANDDESK_DB.prepare("SELECT id,name,email,passwordHash FROM registrationRequests WHERE id=? AND status='pending' AND expiresAt>datetime('now')").bind(id).first<any>();
  if(!requestRow)return noStore({error:"Yêu cầu không tồn tại, đã hết hạn hoặc đã được xử lý."},404);
  if(decision==="approved"){
    const existing=await env.SANDDESK_DB.prepare("SELECT id FROM users WHERE lower(email)=? LIMIT 1").bind(requestRow.email.toLowerCase()).first();
    if(existing)return noStore({error:"Email đã được sử dụng bởi tài khoản khác."},409);
    const openId=crypto.randomUUID();
    const results=await env.SANDDESK_DB.batch([
      env.SANDDESK_DB.prepare("UPDATE registrationRequests SET status='approved',decidedAt=datetime('now'),decidedBy='admin',passwordHash=NULL WHERE id=? AND status='pending'").bind(id),
      env.SANDDESK_DB.prepare("INSERT INTO users (openId,name,email,loginMethod,passwordHash,role) SELECT ?,?,?, 'email', ?, 'user' WHERE EXISTS (SELECT 1 FROM registrationRequests WHERE id=? AND status='approved')").bind(openId,requestRow.name,requestRow.email,requestRow.passwordHash,id)
    ]);
    if(!results[0]?.meta?.changes||!results[1]?.meta?.changes)return noStore({error:"Không thể hoàn tất phê duyệt; kiểm tra email trùng hoặc trạng thái yêu cầu."},409);
  } else {
    const result=await env.SANDDESK_DB.prepare("UPDATE registrationRequests SET status='rejected',decidedAt=datetime('now'),decidedBy='admin',passwordHash=NULL WHERE id=? AND status='pending'").bind(id).run();
    if(!result.meta.changes)return noStore({error:"Yêu cầu đã được xử lý ở phiên khác."},409);
  }
  return noStore({success:true,status:decision});
};