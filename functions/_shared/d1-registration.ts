import { COOKIE_NAME, SESSION_SECONDS, getCookie, cookieHeader } from "./admin-auth";

export interface RegistrationEnv {
  SANDDESK_DB: D1Database;
  ADMIN_SESSION_SECRET?: string;
  MANUS_PROJECT_ID?: string;
}
const enc = new TextEncoder();
function b64(bytes: Uint8Array) { let s=""; for (const b of bytes) s+=String.fromCharCode(b); return btoa(s).replace(/\\+/g,"-").replace(/\\//g,"_").replace(/=+$/g,""); }
function unb64(s: string) { const v=s.replace(/-/g,"+").replace(/_/g,"/"); const raw=atob(v+"=".repeat((4-v.length%4)%4)); return Uint8Array.from(raw,c=>c.charCodeAt(0)); }
async function hmac(secret:string) { const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]); return key; }
export async function hashPassword(password:string) {
  const salt=crypto.getRandomValues(new Uint8Array(16));
  const material=await crypto.subtle.importKey("raw",enc.encode(password),"PBKDF2",false,["deriveBits"]);
  const bits=await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt,iterations:210000},material,256);
  return "pbkdf2$210000$"+b64(salt)+"$"+b64(new Uint8Array(bits));
}
export async function verifyPassword(password:string,encoded:string) {
  const [alg,n,saltText,hashText]=encoded.split("$"); const iterations=Number(n);
  if(alg!=="pbkdf2"||!Number.isInteger(iterations)||iterations<100000||iterations>1000000||!saltText||!hashText)return false;
  try {
    const material=await crypto.subtle.importKey("raw",enc.encode(password),"PBKDF2",false,["deriveBits"]);
    const bits=await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:unb64(saltText),iterations},material,256);
    const a=new Uint8Array(bits),b=unb64(hashText); if(a.length!==b.length)return false;
    let diff=0; for(let i=0;i<a.length;i++)diff|=a[i]^b[i]; return diff===0;
  } catch { return false; }
}
export async function createMemberSession(openId:string,name:string,secret:string,appId:string) {
  const now=Math.floor(Date.now()/1000);
  const header=b64(enc.encode(JSON.stringify({alg:"HS256",typ:"JWT"})));
  const payload=b64(enc.encode(JSON.stringify({openId,appId,name,iat:now,exp:now+SESSION_SECONDS})));
  const input=header+"."+payload; const sig=await crypto.subtle.sign("HMAC",await hmac(secret),enc.encode(input));
  return input+"."+b64(new Uint8Array(sig));
}
export async function verifyMemberSession(request:Request,env:RegistrationEnv) {
  const token=getCookie(request),secret=env.ADMIN_SESSION_SECRET||"";
  if(!token||!secret||token.length>4096)return null;
  const p=token.split("."); if(p.length!==3)return null;
  try {
    const header=JSON.parse(new TextDecoder().decode(unb64(p[0]))),payload=JSON.parse(new TextDecoder().decode(unb64(p[1])));
    const now=Math.floor(Date.now()/1000);
    if(header.alg!=="HS256"||payload.appId!==(env.MANUS_PROJECT_ID||"")||!payload.openId||payload.openId==="sanddesk-admin"||!Number.isInteger(payload.exp)||payload.exp<=now)return null;
    const ok=await crypto.subtle.verify("HMAC",await hmac(secret),unb64(p[2]),enc.encode(p[0]+"."+p[1]));
    return ok?{openId:String(payload.openId),name:String(payload.name||"")}:null;
  } catch { return null; }
}
export function noStore(body:unknown,status=200,headers?:HeadersInit) { const h=new Headers(headers); h.set("Cache-Control","no-store"); return Response.json(body,{status,headers:h}); }
export function sessionCookie(token:string) { return cookieHeader(token,SESSION_SECONDS); }
export { COOKIE_NAME };
