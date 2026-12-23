import { useMemo, useState } from "react";
import { ArrowLeft, Braces, Check, ChevronDown, Code2, Command, File, FileJson, Folder, FolderOpen, HardDrive, Layers3, Play, Plus, RefreshCw, Search, Settings2, ShieldCheck, Terminal, X } from "lucide-react";
import { Link } from "wouter";

type Entry = { path: string; kind: "file" | "folder"; content?: string };
type Log = { command?: string; output: string; tone?: "muted" | "error" | "success" };

const seed: Entry[] = [
  { path: "/workspace", kind: "folder" },
  { path: "/workspace/README.md", kind: "file", content: "# OPECLAX Workspace\n\nWelcome to your browser workspace.\n" },
  { path: "/workspace/package.json", kind: "file", content: '{\n  "name": "my-workspace",\n  "private": true,\n  "version": "0.1.0"\n}\n' },
  { path: "/workspace/src", kind: "folder" },
  { path: "/workspace/src/index.ts", kind: "file", content: 'console.log("Hello from OPECLAX");\n' },
  { path: "/workspace/config.json", kind: "file", content: '{\n  "runtime": "browser-virtual",\n  "network": false,\n  "persist": false\n}\n' },
];

const starter = [
  "OPECLAX Cloud Sandbox · browser workspace",
  "This terminal is a safe virtual shell, not a Linux VM.",
  "Type help to see supported commands.",
];

export default function CloudSandbox() {
  const [entries, setEntries] = useState<Entry[]>(seed);
  const [cwd, setCwd] = useState("/workspace");
  const [command, setCommand] = useState("");
  const [logs, setLogs] = useState<Log[]>(starter.map(output => ({ output, tone: "muted" })));
  const [active, setActive] = useState<"terminal" | "files" | "json">("terminal");
  const [selected, setSelected] = useState("/workspace/config.json");
  const [jsonDraft, setJsonDraft] = useState(seed.find(x => x.path.endsWith("config.json"))?.content ?? "{}");
  const [filter, setFilter] = useState("");
  const [showHelp, setShowHelp] = useState(false);

  const visibleEntries = useMemo(() => entries.filter(entry => {
    const parent = entry.path.slice(0, entry.path.lastIndexOf("/")) || "/";
    return parent === cwd && entry.path.toLowerCase().includes(filter.toLowerCase());
  }), [entries, cwd, filter]);
  const selectedEntry = entries.find(entry => entry.path === selected);
  const jsonValid = (() => { try { JSON.parse(jsonDraft); return true; } catch { return false; } })();

  function resolvePath(target: string) {
    if (!target || target === ".") return cwd;
    if (target === "~") return "/home/opeclax";
    if (target === "..") return cwd.slice(0, cwd.lastIndexOf("/")) || "/";
    return target.startsWith("/") ? target.replace(/\/$/, "") : (cwd + "/" + target).replace(/\/+/g, "/");
  }

  function runCommand(raw = command) {
    const input = raw.trim();
    if (!input) return;
    const [name, ...args] = input.split(/\s+/);
    let output = "";
    let tone: Log["tone"] = "muted";
    if (name === "help") output = "Available: help, pwd, ls, cd, echo, whoami, uname, date, cat, touch, mkdir, rm, clear, status\nFile writes are kept in this tab's in-memory workspace only.";
    else if (name === "clear") { setLogs([]); setCommand(""); return; }
    else if (name === "pwd") output = cwd;
    else if (name === "whoami") output = "opeclax";
    else if (name === "uname") output = "OPECLAX browser-virtual (not a Linux kernel)";
    else if (name === "date") output = new Date().toString();
    else if (name === "status") output = "Runtime: browser-virtual\nIsolation: browser JavaScript context\nNetwork: disabled\nPersistence: session memory\nLinux VM: not connected";
    else if (name === "echo") output = input.slice(5);
    else if (name === "ls") output = visibleEntries.map(e => e.kind === "folder" ? e.path.split("/").pop() + "/" : e.path.split("/").pop()).join("  ") || "(empty)";
    else if (name === "cd") { const next = resolvePath(args[0] || "/workspace"); if (entries.some(e => e.path === next && e.kind === "folder") || next === "/") { setCwd(next); output = ""; } else { output = "cd: no such directory: " + next; tone = "error"; } }
    else if (name === "cat") { const path = resolvePath(args[0] || ""); const file = entries.find(e => e.path === path && e.kind === "file"); if (file) output = file.content || ""; else { output = "cat: file not found: " + path; tone = "error"; } }
    else if (name === "touch" || name === "mkdir") { const path = resolvePath(args[0] || (name === "touch" ? "new-file.txt" : "new-folder")); if (entries.some(e => e.path === path)) { output = name + ": already exists: " + path; tone = "error"; } else { setEntries(prev => [...prev, { path, kind: name === "mkdir" ? "folder" : "file", content: "" }]); output = name === "mkdir" ? "created directory " + path : "created file " + path; tone = "success"; } }
    else if (name === "rm") { const path = resolvePath(args[0] || ""); if (!args[0]) { output = "rm: missing operand"; tone = "error"; } else { setEntries(prev => prev.filter(e => e.path !== path && !e.path.startsWith(path + "/"))); output = "removed " + path; tone = "success"; } }
    else { output = name + ": command not available in browser-virtual shell. Type help."; tone = "error"; }
    setLogs(prev => [...prev, { command: input, output, tone }]);
    setCommand("");
  }

  function saveJson() {
    if (!jsonValid) return;
    setEntries(prev => prev.map(e => e.path === selected ? { ...e, content: jsonDraft } : e));
    setLogs(prev => [...prev, { output: "Saved " + selected + " to the in-memory workspace.", tone: "success" }]);
  }

  return <main className="min-h-screen bg-[#070707] text-[#ededed]">
    <header className="flex h-14 items-center justify-between border-b border-[#252525] px-4 sm:px-6">
      <div className="flex items-center gap-3"><Link href="/" className="grid h-8 w-8 place-items-center border border-[#303030] text-[#aaa] hover:text-white"><ArrowLeft size={16}/></Link><div className="flex items-center gap-2"><div className="grid h-7 w-7 place-items-center bg-white text-black"><Layers3 size={16}/></div><div><div className="text-sm font-semibold tracking-wide">OPECLAX <span className="font-normal text-[#858585]">CLOUD SANDBOX</span></div><div className="text-[10px] uppercase tracking-[.18em] text-[#666]">Workspace preview</div></div></div></div>
      <div className="flex items-center gap-2 text-[11px] text-[#888]"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400"/><span>LOCAL VIRTUAL MODE</span><span className="hidden sm:inline border-l border-[#333] pl-2">NO VM CONNECTED</span></div>
    </header>
    <div className="mx-auto max-w-[1500px] p-3 sm:p-5">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><div className="text-[11px] uppercase tracking-[.2em] text-[#777]">Development environment / Preview</div><h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">My Workspace</h1><p className="mt-1 text-sm text-[#888]">A unified browser workspace for files, shell commands and structured config.</p></div><div className="flex gap-2"><button onClick={() => {setEntries(seed);setCwd("/workspace");setLogs(starter.map(output=>({output,tone:"muted"})));}} className="flex h-9 items-center gap-2 border border-[#303030] px-3 text-xs text-[#aaa] hover:border-[#666] hover:text-white"><RefreshCw size={13}/> Reset workspace</button><button onClick={() => setShowHelp(v=>!v)} className="flex h-9 items-center gap-2 border border-[#303030] px-3 text-xs text-[#aaa] hover:text-white"><Command size={13}/> Shortcuts</button></div></div>
      <div className="grid gap-3 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="border border-[#282828] bg-[#0b0b0b]">
          <div className="flex h-11 items-center justify-between border-b border-[#252525] px-3"><span className="text-[10px] font-semibold uppercase tracking-[.18em] text-[#777]">Workspace</span><button onClick={()=>setActive("files")} className="text-[#888] hover:text-white"><Plus size={15}/></button></div>
          <div className="p-2"><div className="mb-2 flex items-center gap-2 px-2 py-1.5 text-xs text-[#aaa]"><FolderOpen size={14}/> /workspace</div>{entries.filter(e=>e.path !== "/workspace").map(e=><button key={e.path} onClick={()=>{setSelected(e.path); if(e.kind==="file" && e.path.endsWith(".json")){setJsonDraft(e.content||"{}");setActive("json");}else setActive("files");}} className={"flex w-full items-center gap-2 px-2 py-2 text-left text-xs "+(selected===e.path?"bg-[#1d1d1d] text-white":"text-[#888] hover:bg-[#151515] hover:text-white")}><span className="text-[#777]">{e.kind==="folder"?<Folder size={14}/>:e.path.endsWith(".json")?<FileJson size={14}/>:<File size={14}/>}</span><span className="truncate">{e.path.split("/").pop()}</span></button>)}</div>
          <div className="mt-3 border-t border-[#252525] p-3"><div className="mb-2 text-[10px] uppercase tracking-[.16em] text-[#666]">Runtime adapter</div><div className="flex items-center gap-2 text-xs text-[#aaa]"><ShieldCheck size={14} className="text-emerald-500"/> Browser virtual</div><div className="mt-1 text-[10px] leading-4 text-[#666]">Safe preview · no host filesystem access</div></div>
        </aside>
        <section className="min-w-0 border border-[#282828] bg-[#0b0b0b]">
          <div className="flex h-11 flex-wrap items-center justify-between border-b border-[#252525] px-2 sm:px-3"><div className="flex h-full items-center gap-1">{(["terminal","files","json"] as const).map(tab=><button key={tab} onClick={()=>setActive(tab)} className={"flex h-full items-center gap-2 border-b-2 px-3 text-xs capitalize "+(active===tab?"border-white text-white":"border-transparent text-[#777] hover:text-white")}>{tab==="terminal"?<Terminal size={14}/>:tab==="files"?<Folder size={14}/>:<Braces size={14}/>} {tab==="json"?"Visual JSON":tab}</button>)}</div><div className="hidden items-center gap-2 text-[10px] text-[#666] sm:flex"><HardDrive size={13}/> SESSION MEMORY</div></div>
          {active==="terminal" && <div className="flex min-h-[520px] flex-col"><div className="flex items-center justify-between border-b border-[#1d1d1d] px-3 py-2 text-[10px] text-[#777]"><span>bash · {cwd}</span><span>SIMULATED SHELL</span></div><div className="flex-1 space-y-3 overflow-auto p-4 font-mono text-xs leading-5 sm:text-[13px]">{logs.map((log,i)=><div key={i}>{log.command&&<div className="flex gap-2 text-[#ddd]"><span className="text-emerald-500">opeclax@browser</span><span className="text-[#777]">{cwd} $</span><span>{log.command}</span></div>}<pre className={"whitespace-pre-wrap break-words "+(log.tone==="error"?"text-rose-400":log.tone==="success"?"text-emerald-400":log.tone==="muted"?"text-[#777]":"text-[#c5c5c5]")}>{log.output}</pre></div>)}</div><form onSubmit={e=>{e.preventDefault();runCommand();}} className="flex items-center gap-2 border-t border-[#242424] p-3 font-mono text-xs"><span className="shrink-0 text-emerald-500">❯</span><input value={command} onChange={e=>setCommand(e.target.value)} autoComplete="off" spellCheck={false} placeholder="Type a command (try: help, ls, pwd)..." className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-[#555]"/><button type="submit" className="grid h-8 w-8 place-items-center border border-[#333] text-[#aaa] hover:text-white"><Play size={13}/></button></form></div>}
          {active==="files" && <div className="min-h-[520px]"><div className="flex items-center gap-2 border-b border-[#222] p-3"><Search size={14} className="text-[#666]"/><input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Filter workspace files..." className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-[#555]"/><span className="text-[10px] text-[#666]">{visibleEntries.length} ITEMS</span></div><div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-3 xl:grid-cols-4">{visibleEntries.map(e=><button key={e.path} onClick={()=>{setSelected(e.path);if(e.kind==="file"&&e.path.endsWith(".json")){setJsonDraft(e.content||"{}");setActive("json");}}} className="flex min-h-24 flex-col items-start justify-between border border-[#262626] bg-[#101010] p-3 text-left hover:border-[#555]"><span className="text-[#999]">{e.kind==="folder"?<Folder size={20}/>:e.path.endsWith(".json")?<FileJson size={20}/>:<File size={20}/>}</span><span className="w-full truncate text-xs text-[#ddd]">{e.path.split("/").pop()}</span><span className="text-[10px] uppercase text-[#666]">{e.kind}</span></button>)}</div><div className="border-t border-[#222] p-3 text-[10px] text-[#666]">Files exist only in this browser session. Export/import and durable storage are not connected yet.</div></div>}
          {active==="json" && <div className="min-h-[520px]"><div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222] p-3"><div className="flex items-center gap-2 text-xs text-[#aaa]"><FileJson size={15}/> {selected.split("/").pop()}</div><div className="flex items-center gap-2"><span className={"text-[10px] "+(jsonValid?"text-emerald-500":"text-rose-400")}>{jsonValid?"VALID JSON":"INVALID JSON"}</span><button onClick={saveJson} disabled={!jsonValid} className="flex h-8 items-center gap-2 border border-[#444] px-3 text-xs text-white disabled:opacity-30"><Check size={13}/> Save</button></div></div><textarea value={jsonDraft} onChange={e=>setJsonDraft(e.target.value)} spellCheck={false} className="min-h-[420px] w-full resize-y bg-[#080808] p-4 font-mono text-xs leading-6 text-[#c8d7c2] outline-none"/><div className="border-t border-[#222] p-3 text-[10px] text-[#666]">JSON editor preview · schema-aware Visual JSON package integration is a later adapter task.</div></div>}
        </section>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3"><div className="border border-[#262626] bg-[#0b0b0b] p-3"><div className="flex items-center gap-2 text-xs text-[#aaa]"><Code2 size={14}/> Execution</div><div className="mt-2 text-sm font-medium">Browser virtual shell</div><div className="mt-1 text-[11px] text-[#666]">Limited safe command set</div></div><div className="border border-[#262626] bg-[#0b0b0b] p-3"><div className="flex items-center gap-2 text-xs text-[#aaa]"><Braces size={14}/> Configuration</div><div className="mt-2 text-sm font-medium">JSON editor</div><div className="mt-1 text-[11px] text-[#666]">Parse validation and in-memory save</div></div><div className="border border-[#262626] bg-[#0b0b0b] p-3"><div className="flex items-center gap-2 text-xs text-[#aaa]"><ShieldCheck size={14}/> Isolation</div><div className="mt-2 text-sm font-medium">No VM / no host access</div><div className="mt-1 text-[11px] text-[#666]">Real Linux runtime requires a separate provider</div></div></div>
      {showHelp&&<div className="fixed inset-0 z-20 grid place-items-center bg-black/70 p-4" onClick={()=>setShowHelp(false)}><div className="w-full max-w-md border border-[#333] bg-[#101010] p-5" onClick={e=>e.stopPropagation()}><div className="flex items-center justify-between"><h2 className="text-sm font-semibold">Preview capabilities</h2><button onClick={()=>setShowHelp(false)}><X size={16}/></button></div><p className="mt-3 text-xs leading-5 text-[#999]">This first integration is intentionally browser-only. It does not run arbitrary host commands, create Linux processes, expose SSH or provision a VM.</p><div className="mt-3 grid grid-cols-2 gap-2 text-xs text-[#bbb]"><span>help · ls · pwd · cd</span><span>echo · date · whoami</span><span>cat · touch · mkdir</span><span>rm · status · clear</span></div><div className="mt-4 border-t border-[#282828] pt-3 text-[10px] text-[#777]">Next adapter: just-bash WASM-compatible runtime, then optional isolated Linux VM provider after free-tier and security review.</div></div></div>}
    </div>
  </main>;
}
