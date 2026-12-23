import { useEffect, useMemo, useState } from "react";
import { Activity, Bot, Check, ChevronRight, CircleAlert, Clock3, GitBranch, Layers3, ListChecks, Pause, Play, Plus, RotateCcw, ShieldCheck, Square, Workflow, X } from "lucide-react";
import { Link } from "wouter";
import { getAgenticAuthUrl, loadSharedWorkspace, saveSharedWorkspace } from "../lib/agentic-storage";

type Agent = { id: string; name: string; role: string; tools: string[]; enabled: boolean };
type Step = { id: string; name: string; agentId: string; kind: "plan" | "execute" | "review"; instruction: string };
type WorkflowDef = { id: string; name: string; description: string; steps: Step[]; updatedAt: string };
type RunEvent = { id: string; at: string; level: "info" | "success" | "warning"; message: string };
type Run = { id: string; workflowId: string; workflowName: string; status: "completed" | "failed" | "cancelled"; startedAt: string; durationMs: number; events: RunEvent[] };

const STORE = "opeclax.agentic.mvp.v1";
const now = () => new Date().toISOString();
const uid = () => globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const seedAgents: Agent[] = [
  { id: "planner", name: "Planner", role: "Phân tích yêu cầu và chia nhỏ công việc", tools: ["workflow.read"], enabled: true },
  { id: "builder", name: "Builder", role: "Thực hiện các bước mô phỏng trong workspace", tools: ["artifact.write"], enabled: true },
  { id: "reviewer", name: "Reviewer", role: "Kiểm tra kết quả và tiêu chí nghiệm thu", tools: ["run.read"], enabled: true },
];
const seedWorkflows: WorkflowDef[] = [{
  id: "starter", name: "Plan → Build → Review", description: "Workflow mẫu chạy an toàn trong chế độ mô phỏng.", updatedAt: now(),
  steps: [
    { id: "s1", name: "Phân tích yêu cầu", agentId: "planner", kind: "plan", instruction: "Tóm tắt mục tiêu và xác định các bước cần làm." },
    { id: "s2", name: "Tạo kết quả mô phỏng", agentId: "builder", kind: "execute", instruction: "Tạo artifact mô phỏng; không gọi shell hay dịch vụ bên ngoài." },
    { id: "s3", name: "Đánh giá kết quả", agentId: "reviewer", kind: "review", instruction: "Đối chiếu đầu ra với yêu cầu và ghi nhận kết quả." },
  ],
}];
const initial = () => {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) return JSON.parse(raw) as { agents: Agent[]; workflows: WorkflowDef[]; runs: Run[] };
  } catch { /* use clean seed */ }
  return { agents: seedAgents, workflows: seedWorkflows, runs: [] as Run[] };
};

export default function AgenticStudio() {
  const [data, setData] = useState(initial);
  const [tab, setTab] = useState<"overview" | "agents" | "workflows" | "runs">("overview");
  const [selectedWorkflow, setSelectedWorkflow] = useState("starter");
  const [newAgentName, setNewAgentName] = useState("");
  const [newWorkflowName, setNewWorkflowName] = useState("");
  const [busy, setBusy] = useState(false);
  const [activeRun, setActiveRun] = useState<Run | null>(null);
  const [notice, setNotice] = useState("Mọi tác vụ đang chạy ở local simulation; chưa kết nối shell, GUI hoặc API bên ngoài.");
  const [sharedReady, setSharedReady] = useState(false);
  const [syncState, setSyncState] = useState<"connecting" | "connected" | "local">("connecting");

  useEffect(() => {
    let cancelled = false;
    void loadSharedWorkspace().then(snapshot => {
      if (cancelled) return;
      if (snapshot) setData(snapshot);
      setSyncState("connected");
    }).catch(() => {
      if (!cancelled) setSyncState("local");
    }).finally(() => {
      if (!cancelled) setSharedReady(true);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    try { localStorage.setItem(STORE, JSON.stringify(data)); }
    catch { setNotice("Không thể lưu localStorage trên trình duyệt này."); }
  }, [data]);

  useEffect(() => {
    if (!sharedReady || syncState !== "connected") return;
    let cancelled = false;
    void saveSharedWorkspace(data).then(() => {
      if (!cancelled) setNotice("Đã đồng bộ workspace lên D1 Preview dùng chung. Workflow vẫn chạy ở chế độ mô phỏng.");
    }).catch(() => {
      if (!cancelled) {
        setSyncState("local");
        setNotice("Không ghi được D1 Preview. Dữ liệu vẫn còn trong local cache; hãy đăng nhập GitHub trong Worker Preview rồi kết nối lại.");
      }
    });
    return () => { cancelled = true; };
  }, [data, sharedReady, syncState]);

  async function reconnectSharedStorage() {
    setSyncState("connecting");
    try {
      const snapshot = await loadSharedWorkspace();
      if (snapshot) setData(snapshot);
      setSyncState("connected");
      setNotice("Đã kết nối shared D1 Preview.");
    } catch {
      setSyncState("local");
      setNotice("Chưa có GitHub session. Mở Authorize storage, đăng nhập GitHub rồi bấm Reconnect.");
    }
  }
  const workflow = data.workflows.find(w => w.id === selectedWorkflow) ?? data.workflows[0];
  const latestRuns = useMemo(() => [...data.runs].sort((a,b) => b.startedAt.localeCompare(a.startedAt)), [data.runs]);
  const appendEvent = (run: Run, level: RunEvent["level"], message: string): Run => ({ ...run, events: [...run.events, { id: uid(), at: now(), level, message }] });

  function createAgent() {
    const name = newAgentName.trim();
    if (!name) return;
    setData(d => ({ ...d, agents: [...d.agents, { id: uid(), name, role: "Agent tùy chỉnh — chưa cấp quyền công cụ", tools: [], enabled: true }] }));
    setNewAgentName("");
    setNotice("Đã tạo agent mới. Agent chưa được cấp quyền công cụ.");
  }
  function createWorkflow() {
    const name = newWorkflowName.trim();
    if (!name) return;
    const item: WorkflowDef = { id: uid(), name, description: "Workflow mới — thêm các bước từ trình biên tập.", updatedAt: now(), steps: [{ id: uid(), name: "Bước lập kế hoạch", agentId: data.agents[0]?.id ?? "planner", kind: "plan", instruction: "Mô tả mục tiêu và đầu ra mong muốn." }] };
    setData(d => ({ ...d, workflows: [...d.workflows, item] }));
    setSelectedWorkflow(item.id); setTab("workflows"); setNewWorkflowName("");
  }
  function addStep() {
    if (!workflow) return;
    const step: Step = { id: uid(), name: `Bước ${workflow.steps.length + 1}`, agentId: data.agents[0]?.id ?? "planner", kind: "execute", instruction: "Mô tả tác vụ; chế độ MVP chỉ ghi nhận mô phỏng." };
    setData(d => ({ ...d, workflows: d.workflows.map(w => w.id === workflow.id ? { ...w, steps: [...w.steps, step], updatedAt: now() } : w) }));
  }
  function updateStep(id: string, patch: Partial<Step>) {
    setData(d => ({ ...d, workflows: d.workflows.map(w => w.id === workflow?.id ? { ...w, steps: w.steps.map(s => s.id === id ? { ...s, ...patch } : s), updatedAt: now() } : w) }));
  }
  function runWorkflow() {
    if (!workflow || busy) return;
    if (!workflow.steps.length) { setNotice("Workflow chưa có bước nào."); return; }
    const started = Date.now();
    setBusy(true);
    let run: Run = { id: uid(), workflowId: workflow.id, workflowName: workflow.name, status: "completed", startedAt: now(), durationMs: 0, events: [] };
    run = appendEvent(run, "info", `Bắt đầu workflow “${workflow.name}” · ${workflow.steps.length} bước`);
    run = appendEvent(run, "warning", "Safety mode: local simulation; không thực thi shell, browser, GUI, network hoặc lệnh ghi dữ liệu bên ngoài.");
    workflow.steps.forEach((step, index) => {
      const agent = data.agents.find(a => a.id === step.agentId);
      run = appendEvent(run, "info", `[${index + 1}/${workflow.steps.length}] ${step.name} · Agent: ${agent?.name ?? "Unknown"} · ${step.kind}`);
      run = appendEvent(run, agent?.enabled ? "success" : "warning", agent?.enabled ? `Mô phỏng hoàn tất: ${step.instruction}` : `Bỏ qua vì agent ${agent?.name ?? step.agentId} đang tắt.`);
    });
    run = appendEvent(run, "success", "Workflow kết thúc. Kết quả chỉ xác nhận mô phỏng, không phải tác vụ ngoài hệ thống.");
    run.durationMs = Date.now() - started;
    setData(d => ({ ...d, runs: [run, ...d.runs].slice(0, 100) }));
    setActiveRun(run); setBusy(false); setTab("runs"); setNotice("Workflow chạy xong ở chế độ mô phỏng. Nhật ký đã được lưu trên trình duyệt này.");
  }
  function clearHistory() { setData(d => ({ ...d, runs: [] })); setActiveRun(null); }

  const nav = [{ id: "overview", label: "Tổng quan", icon: Activity }, { id: "agents", label: "Agent Hub", icon: Bot }, { id: "workflows", label: "Workflow Studio", icon: Workflow }, { id: "runs", label: "Run Center", icon: ListChecks }] as const;

  return <main className="min-h-screen bg-[#050505] text-[#eee]">
    <header className="flex h-14 items-center justify-between border-b border-[#262626] px-4 sm:px-6">
      <div className="flex items-center gap-3"><Link href="/" className="grid h-8 w-8 place-items-center border border-[#303030] text-[#aaa] hover:text-white"><ChevronRight className="rotate-180" size={16}/></Link><div className="grid h-7 w-7 place-items-center bg-white text-black"><Layers3 size={16}/></div><div><div className="text-sm font-semibold tracking-wide">OPECLAX <span className="font-normal text-[#888]">AGENTIC</span></div><div className="text-[10px] uppercase tracking-[.18em] text-[#666]">MVP · Preview</div></div></div>
      <div className="flex items-center gap-2">
        <a href={getAgenticAuthUrl()} className="flex h-8 items-center border border-[#333] px-2 text-[10px] text-[#aaa] hover:text-white">Authorize storage</a>
        <button onClick={() => void reconnectSharedStorage()} className="h-8 border border-[#444] px-2 text-[10px] hover:bg-white hover:text-black">Reconnect</button>
        <span className={`flex items-center gap-2 text-[10px] uppercase tracking-wider ${syncState === "connected" ? "text-emerald-300" : "text-amber-300"}`}><span className={`h-1.5 w-1.5 ${syncState === "connected" ? "bg-emerald-400" : "bg-amber-400"}`}/> {syncState === "connected" ? "D1 shared" : syncState === "connecting" ? "Connecting" : "Local cache"}</span>
      </div>
    </header>
    <div className="mx-auto grid max-w-[1500px] gap-5 p-4 md:grid-cols-[220px_1fr] md:p-6">
      <aside className="space-y-4">
        <div className="border border-[#262626] p-3"><div className="text-[10px] uppercase tracking-[.2em] text-[#777]">Workspace</div><div className="mt-2 text-sm font-medium">Agentic Control</div><div className="mt-1 text-xs text-[#777]">Preview environment</div></div>
        <nav className="grid grid-cols-2 gap-1 md:grid-cols-1">{nav.map(item => { const Icon = item.icon; return <button key={item.id} onClick={() => setTab(item.id)} className={`flex h-10 items-center gap-2 border px-3 text-left text-xs transition-colors ${tab === item.id ? "border-[#777] bg-[#171717] text-white" : "border-transparent text-[#888] hover:border-[#333] hover:text-white"}`}><Icon size={15}/>{item.label}</button>; })}</nav>
        <div className="border border-[#262626] p-3"><div className="flex items-center gap-2 text-xs text-emerald-300"><ShieldCheck size={14}/> Safety boundary</div><p className="mt-2 text-[11px] leading-5 text-[#777]">Chỉ mô phỏng node và lưu log local. Không chạy code, shell, GUI, network hoặc công cụ ghi dữ liệu.</p></div>
      </aside>
      <section className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><div className="text-[10px] uppercase tracking-[.2em] text-[#777]">Agent orchestration / Preview</div><h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{nav.find(n => n.id === tab)?.label}</h1><p className="mt-1 text-xs text-[#888]">Tạo agent, thiết kế workflow và kiểm tra nhật ký thực thi.</p></div><Link href="/cloud" className="flex h-9 items-center gap-2 border border-[#333] px-3 text-xs text-[#aaa] hover:text-white">Cloud Sandbox <ChevronRight size={14}/></Link><Link href="/agents/integrations" className="flex h-9 items-center gap-2 border border-[#333] px-3 text-xs text-[#aaa] hover:text-white">Integrations <ChevronRight size={14}/></Link></div>
        <div className="border border-[#303030] bg-[#0c0c0c] px-3 py-2 text-[11px] text-[#aaa]">{notice}</div>
        {tab === "overview" && <div className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-3">{[{label:"Agents",value:data.agents.length},{label:"Workflows",value:data.workflows.length},{label:"Runs",value:data.runs.length}].map(x=><div key={x.label} className="border border-[#262626] p-4"><div className="text-[10px] uppercase tracking-widest text-[#777]">{x.label}</div><div className="mt-2 text-3xl tabular-nums">{x.value}</div></div>)}</div>
          <div className="grid gap-3 lg:grid-cols-2"><div className="border border-[#262626] p-4"><div className="flex items-center gap-2 text-sm font-medium"><Bot size={16}/> Agent roster</div>{data.agents.map(a=><div key={a.id} className="mt-3 flex items-center justify-between border-t border-[#222] pt-3"><div><div className="text-xs">{a.name}</div><div className="mt-1 text-[10px] text-[#777]">{a.role}</div></div><span className="text-[10px] text-emerald-300">{a.enabled?"ENABLED":"DISABLED"}</span></div>)}</div><div className="border border-[#262626] p-4"><div className="flex items-center gap-2 text-sm font-medium"><Clock3 size={16}/> Recent runs</div>{latestRuns.slice(0,5).map(r=><div key={r.id} className="mt-3 flex justify-between border-t border-[#222] pt-3 text-xs"><span>{r.workflowName}</span><span className="text-emerald-300">{r.status}</span></div>)}{!latestRuns.length&&<p className="mt-4 text-xs text-[#666]">Chưa có lần chạy nào.</p>}</div></div>
          <div className="border border-[#262626] p-4"><div className="flex items-center gap-2 text-sm font-medium"><GitBranch size={16}/> Quick start</div><p className="mt-2 text-xs text-[#888]">Chọn workflow mẫu, xem các node rồi chạy mô phỏng để tạo nhật ký.</p><button onClick={()=>setTab("workflows")} className="mt-3 flex h-9 items-center gap-2 border border-[#444] px-3 text-xs hover:bg-white hover:text-black">Open Workflow Studio <ChevronRight size={14}/></button></div>
        </div>}
        {tab === "agents" && <div className="space-y-3">
          <div className="flex gap-2"><input value={newAgentName} onChange={e=>setNewAgentName(e.target.value)} onKeyDown={e=>e.key==="Enter"&&createAgent()} placeholder="Tên agent mới..." className="h-10 min-w-0 flex-1 border border-[#333] bg-black px-3 text-xs outline-none focus:border-[#888]"/><button onClick={createAgent} className="flex h-10 items-center gap-2 border border-[#555] px-3 text-xs hover:bg-white hover:text-black"><Plus size={14}/> Create agent</button></div>
          <div className="grid gap-2 lg:grid-cols-2">{data.agents.map(a=><article key={a.id} className="border border-[#292929] p-4"><div className="flex items-start justify-between"><div className="flex items-center gap-2"><div className="grid h-9 w-9 place-items-center border border-[#333]"><Bot size={17}/></div><div><h3 className="text-sm font-medium">{a.name}</h3><p className="text-[10px] text-[#777]">{a.id}</p></div></div><button onClick={()=>setData(d=>({...d,agents:d.agents.map(x=>x.id===a.id?{...x,enabled:!x.enabled}:x)}))} className="h-8 border border-[#333] px-2 text-[10px]">{a.enabled?"Disable":"Enable"}</button></div><p className="mt-3 text-xs text-[#999]">{a.role}</p><div className="mt-3 flex flex-wrap gap-1">{a.tools.map(t=><span key={t} className="border border-[#333] px-2 py-1 text-[9px] text-[#888]">{t}</span>)}{!a.tools.length&&<span className="text-[10px] text-amber-300">No tools granted</span>}</div></article>)}</div>
        </div>}
        {tab === "workflows" && <div className="grid gap-3 xl:grid-cols-[260px_1fr]">
          <div className="space-y-2"><div className="flex gap-1"><input value={newWorkflowName} onChange={e=>setNewWorkflowName(e.target.value)} onKeyDown={e=>e.key==="Enter"&&createWorkflow()} placeholder="Tên workflow..." className="h-9 min-w-0 flex-1 border border-[#333] bg-black px-2 text-[11px] outline-none"/><button onClick={createWorkflow} className="grid h-9 w-9 place-items-center border border-[#444]"><Plus size={15}/></button></div>{data.workflows.map(w=><button key={w.id} onClick={()=>setSelectedWorkflow(w.id)} className={`block w-full border p-3 text-left ${workflow?.id===w.id?"border-[#777] bg-[#151515]":"border-[#292929] hover:border-[#555]"}`}><div className="text-xs">{w.name}</div><div className="mt-1 text-[10px] text-[#777]">{w.steps.length} steps</div></button>)}</div>
          {workflow&&<div className="min-w-0 border border-[#292929] p-3 sm:p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-sm font-semibold">{workflow.name}</h2><p className="mt-1 text-[10px] text-[#777]">{workflow.description}</p></div><button onClick={runWorkflow} disabled={busy} className="flex h-9 items-center gap-2 border border-[#666] px-3 text-xs hover:bg-white hover:text-black disabled:opacity-40"><Play size={14}/> Run simulation</button></div>
            <div className="mt-4 space-y-2">{workflow.steps.map((step,index)=><div key={step.id} className="border border-[#292929] p-3"><div className="mb-2 flex items-center justify-between"><span className="text-[10px] uppercase tracking-wider text-[#777]">NODE {String(index+1).padStart(2,"0")} · {step.kind}</span><button onClick={()=>setData(d=>({...d,workflows:d.workflows.map(w=>w.id===workflow.id?{...w,steps:w.steps.filter(s=>s.id!==step.id)}:w)}))} className="text-[#666] hover:text-red-300"><X size={14}/></button></div><div className="grid gap-2 sm:grid-cols-2"><input value={step.name} onChange={e=>updateStep(step.id,{name:e.target.value})} className="h-9 border border-[#333] bg-black px-2 text-xs outline-none"/><select value={step.agentId} onChange={e=>updateStep(step.id,{agentId:e.target.value})} className="h-9 border border-[#333] bg-black px-2 text-xs">{data.agents.map(a=><option key={a.id} value={a.id}>{a.name}{a.enabled?"":" (disabled)"}</option>)}</select><select value={step.kind} onChange={e=>updateStep(step.id,{kind:e.target.value as Step["kind"]})} className="h-9 border border-[#333] bg-black px-2 text-xs"><option value="plan">Plan</option><option value="execute">Execute (simulated)</option><option value="review">Review</option></select><input value={step.instruction} onChange={e=>updateStep(step.id,{instruction:e.target.value})} className="h-9 border border-[#333] bg-black px-2 text-xs outline-none"/></div></div>)}</div>
            <button onClick={addStep} className="mt-3 flex h-9 items-center gap-2 border border-dashed border-[#444] px-3 text-xs text-[#aaa] hover:text-white"><Plus size={14}/> Add node</button>
          </div>}
        </div>}
        {tab === "runs" && <div className="space-y-3">
          <div className="flex items-center justify-between"><div className="text-xs text-[#888]">{data.runs.length} recorded runs · {syncState === "connected" ? "shared D1 storage" : "local browser cache"}</div><button onClick={clearHistory} className="flex h-8 items-center gap-2 border border-[#333] px-2 text-[10px] text-[#999] hover:text-white"><RotateCcw size={12}/> Clear history</button></div>
          {latestRuns.map(run=><article key={run.id} className="border border-[#292929] p-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><div className="text-xs font-medium">{run.workflowName}</div><div className="mt-1 text-[10px] text-[#777]">{new Date(run.startedAt).toLocaleString("vi-VN")} · {run.durationMs} ms · {run.id.slice(0,12)}</div></div><span className="border border-emerald-900 px-2 py-1 text-[9px] text-emerald-300">{run.status.toUpperCase()}</span></div><div className="mt-3 space-y-2 border-t border-[#222] pt-3">{run.events.map(ev=><div key={ev.id} className="grid grid-cols-[70px_1fr] gap-2 text-[10px]"><span className="text-[#666]">{new Date(ev.at).toLocaleTimeString("vi-VN")}</span><span className={ev.level==="success"?"text-emerald-300":ev.level==="warning"?"text-amber-300":"text-[#aaa]"}>{ev.message}</span></div>)}</div></article>)}
          {!latestRuns.length&&<div className="border border-dashed border-[#333] p-10 text-center text-xs text-[#666]">Chưa có nhật ký. Chạy workflow trong Workflow Studio để bắt đầu.</div>}
        </div>}
      </section>
    </div>
  </main>;
}
