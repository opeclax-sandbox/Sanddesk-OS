import { useEffect, useState } from "react";
import { ArrowLeft, Bot, CheckCircle2, CircleAlert, ExternalLink, KeyRound, Plug, ShieldCheck, Workflow, Wrench } from "lucide-react";
import { Link } from "wouter";
import { getAgenticAuthUrl, AGENTIC_API_BASE } from "../lib/agentic-storage";

type ProviderStatus = { ok: boolean; provider: string; api: string; enabled: boolean; configured: boolean; model: string | null; capabilities: string[]; unavailable: string[] };

const groups = [
  { title: "Agent runtime", description: "Responses API, model adapter và server-side execution.", items: ["OpenAI Responses API", "Server-side API secret", "Request timeout + error normalization"] },
  { title: "Tools & extensions", description: "Mở rộng công cụ theo schema, không cấp quyền mặc định.", items: ["Function calling registry", "MCP Streamable HTTP", "Skills / SKILL.md registry"] },
  { title: "Safety & evaluation", description: "Kiểm soát trước khi gọi công cụ và đánh giá kết quả.", items: ["Tool permission scopes", "Human approval gate", "Workflow evals + audit events"] },
  { title: "Observability", description: "Theo dõi hiệu năng và chi phí khi provider được bật.", items: ["Run event trace", "Latency + token usage", "Failure and retry metrics"] },
];

export default function AgenticIntegrations() {
  const [status, setStatus] = useState<ProviderStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [prompt, setPrompt] = useState("Tóm tắt vai trò của Agent Planner trong workflow multi-agent.");
  const [answer, setAnswer] = useState("");
  const [running, setRunning] = useState(false);

  async function refresh() {
    setLoading(true); setError("");
    try {
      const response = await fetch(`${AGENTIC_API_BASE}/api/agentic/status`, { credentials: "omit", cache: "no-store" });
      if (!response.ok) throw new Error(`API status HTTP ${response.status}`);
      setStatus(await response.json() as ProviderStatus);
    } catch (e) { setError(e instanceof Error ? e.message : "Không đọc được trạng thái provider."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void refresh(); }, []);

  async function testProvider() {
    setRunning(true); setAnswer(""); setError("");
    try {
      const response = await fetch("/api/agentic/respond", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ input: prompt, instructions: "Bạn là Agent Planner của OPECLAX. Trả lời ngắn gọn bằng tiếng Việt." }) });
      const payload = await response.json() as { outputText?: string; error?: { message?: string } };
      if (!response.ok) throw new Error(payload.error?.message ?? `Request HTTP ${response.status}`);
      setAnswer(payload.outputText ?? "(Không có output_text)");
    } catch (e) { setError(e instanceof Error ? e.message : "Không chạy được provider."); }
    finally { setRunning(false); }
  }

  return <main className="min-h-screen bg-[#050505] text-[#eee]">
    <header className="flex h-14 items-center gap-3 border-b border-[#262626] px-4 sm:px-6">
      <Link href="/agents" className="grid h-8 w-8 place-items-center border border-[#333] text-[#aaa] hover:text-white"><ArrowLeft size={15}/></Link>
      <div className="grid h-7 w-7 place-items-center border border-[#444]"><Plug size={15}/></div>
      <div><div className="text-sm font-semibold">AGENTIC <span className="font-normal text-[#888]">INTEGRATIONS</span></div><div className="text-[10px] uppercase tracking-[.16em] text-[#666]">Provider · Tools · Governance</div></div>
    </header>
    <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
      <div><div className="text-[10px] uppercase tracking-[.2em] text-[#777]">Platform extensions</div><h1 className="mt-1 text-2xl font-semibold">Integrations & Runtime</h1><p className="mt-2 max-w-2xl text-xs leading-5 text-[#888]">Kết nối AI qua backend, quản lý công cụ và quyền thực thi. API key không bao giờ được gửi xuống trình duyệt.</p></div>
      <section className="border border-[#303030] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><Bot size={17}/><h2 className="text-sm font-semibold">OpenAI Responses API</h2></div><div className="flex gap-2"><a href={getAgenticAuthUrl()} className="flex h-8 items-center border border-[#444] px-3 text-[10px] text-[#aaa] hover:text-white">Authorize Preview</a><button onClick={()=>void refresh()} className="h-8 border border-[#444] px-3 text-[10px] hover:bg-white hover:text-black">Refresh status</button></div></div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="border border-[#292929] p-3"><div className="text-[10px] uppercase tracking-wider text-[#777]">Provider</div><div className="mt-2 text-sm">OpenAI</div></div>
          <div className="border border-[#292929] p-3"><div className="text-[10px] uppercase tracking-wider text-[#777]">Connection</div><div className="mt-2 text-sm">{loading?"Checking…":status?.enabled?"Enabled":"Disabled"}</div></div>
          <div className="border border-[#292929] p-3"><div className="text-[10px] uppercase tracking-wider text-[#777]">Model</div><div className="mt-2 text-sm">{status?.model ?? "Not configured"}</div></div>
        </div>
        <div className="mt-3 flex items-start gap-2 text-[11px] text-[#999]">{status?.enabled?<CheckCircle2 size={14} className="mt-0.5 text-emerald-300"/>:<CircleAlert size={14} className="mt-0.5 text-amber-300"/>}<span>{loading?"Đang kiểm tra cấu hình server…":status?.enabled?"Provider đã bật. Request có thể phát sinh chi phí theo mức sử dụng API.":"Provider đang OFF hoặc server chưa được cấu hình. Không gửi request và không phát sinh chi phí."}</span></div>
        {error&&<div className="mt-3 border border-amber-900 p-3 text-xs text-amber-200">{error}. Mở Authorize Preview, đăng nhập GitHub rồi bấm Refresh status.</div>}
        <div className="mt-4 border-t border-[#252525] pt-4"><label className="text-[10px] uppercase tracking-wider text-[#777]">Provider smoke test</label><textarea value={prompt} onChange={e=>setPrompt(e.target.value)} rows={3} className="mt-2 w-full border border-[#333] bg-black p-3 text-xs outline-none focus:border-[#777]"/><button disabled={!status?.enabled||running||!prompt.trim()} onClick={()=>void testProvider()} className="mt-2 h-9 border border-[#555] px-3 text-xs hover:bg-white hover:text-black disabled:cursor-not-allowed disabled:opacity-40">{running?"Running…":"Send test request"}</button>{answer&&<pre className="mt-3 whitespace-pre-wrap border border-[#292929] bg-[#0b0b0b] p-3 text-xs leading-5">{answer}</pre>}</div>
        <div className="mt-4 flex flex-wrap gap-3 text-[11px]"><a className="flex items-center gap-1 text-[#aaa] hover:text-white" href="https://platform.openai.com/home" target="_blank" rel="noreferrer">OpenAI Platform <ExternalLink size={11}/></a><a className="flex items-center gap-1 text-[#aaa] hover:text-white" href="https://developers.openai.com/api/docs" target="_blank" rel="noreferrer">API documentation <ExternalLink size={11}/></a></div>
      </section>
      <div className="grid gap-3 md:grid-cols-2">{groups.map((group,index)=><section key={group.title} className="border border-[#292929] p-4"><div className="flex items-center gap-2">{index===0?<Bot size={15}/>:index===1?<Wrench size={15}/>:index===2?<ShieldCheck size={15}/>:<Workflow size={15}/>}<h2 className="text-sm font-medium">{group.title}</h2></div><p className="mt-2 text-[11px] text-[#777]">{group.description}</p><ul className="mt-3 space-y-2">{group.items.map(item=><li key={item} className="flex items-center justify-between border-t border-[#222] pt-2 text-xs"><span>{item}</span><span className="text-[9px] uppercase tracking-wider text-amber-300">Planned</span></li>)}</ul></section>)}</div>
      <section className="flex items-start gap-3 border border-[#303030] p-4"><KeyRound size={16} className="mt-0.5 text-[#999]"/><div><h3 className="text-xs font-semibold">Secret handling</h3><p className="mt-1 text-[11px] leading-5 text-[#888]">Chỉ cấu hình OPENAI_API_KEY trong server-side secret manager; OPENAI_AGENTIC_ENABLED mặc định không bật và OPENAI_AGENTIC_MODEL phải được chỉ định. Không nhập API key trong form, localStorage hoặc mã nguồn.</p></div></section>
    </div>
  </main>;
}
