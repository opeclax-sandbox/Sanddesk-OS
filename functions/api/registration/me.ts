import { noStore, verifyMemberSession, type RegistrationEnv } from "../../_shared/d1-registration";
interface Env extends RegistrationEnv {}
export const onRequestGet: PagesFunction<Env> = async ({request,env}) => {
  if(!env.SANDDESK_DB)return noStore({error:"D1 is unavailable."},503);
  const session=await verifyMemberSession(request,env); if(!session)return noStore({authenticated:false},401);
  const user=await env.SANDDESK_DB.prepare("SELECT name,email,role FROM users WHERE openId=? LIMIT 1").bind(session.openId).first<any>();
  if(!user)return noStore({authenticated:false},401);
  return noStore({name:user.name,email:user.email,role:user.role});
};