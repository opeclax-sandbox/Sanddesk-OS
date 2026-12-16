import { useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowDown, ArrowLeft, ArrowRight, Bot, Check, ChevronDown, CircleDot,
  Code2, Copy, File, FileCode2, FileJson, FilePlus2, Folder, FolderOpen,
  GitBranch, Maximize2, Menu, MessageSquare, Play, Plus, Search, Send,
  Settings2, Sparkles, Terminal, X, GitPullRequest, RefreshCw, AlertCircle,
} from "lucide-react";
import { useLocation } from "wouter";
import { COOKIE_NAME } from "@shared/const";
import "./CodeEditor.css";

type EditorFile = { path: string; content: string; originalContent: string; language: string; sha: string };
type RepoEntry = { path: string; sha: string; size: number };
type PendingChange = { path: string; operation: "create" | "update" | "delete"; content: string };
type ChatMessage = { role: "user" | "assistant"; content: string };
export default function CodeEditor() {
  const [, setLocation] = useLocation();
  const [files, setFiles] = useState<EditorFile[]>([]);\n  const [treeFiles, setTreeFiles] = useState<RepoEntry[]>([]);\n  const [baseSha, setBaseSha] = useState("");\n  const [repoLoading, setRepoLoading] = useState(false);\n  const [repoError, setRepoError] = useState("");\n  const [pendingChanges, setPendingChanges] = useState<PendingChange[]>([]);\n  const [patchSummary, setPatchSummary] = useState("");\n  const [applyPending, setApplyPending] = useState(false);
  const [activePath, setActivePath] = useState("");
  const [mode, setMode] = useState<"agent" | "copilot">("agent");
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [panel, setPanel] = useState<"assistant" | "terminal" | "review">("assistant");
  const [filter, setFilter] = useState("");
  const [mobilePane, setMobilePane] = useState<"files" | "editor" | "ai">("editor");
  const [copied, setCopied] = useState(false);
  const [aiPending, setAiPending] = useState(false);
  const [terminalCommand, setTerminalCommand] = useState("pnpm test");
  const [terminalPending, setTerminalPending] = useState(false);
  const [terminalOutput, setTerminalOutput] = useState("Vercel Sandbox terminal is ready to initialize.");
  const activeFile = files.find(file => file.path === activePath) ?? files[0] ?? { path: activePath || "Select a file", content: "", originalContent: "", language: "text", sha: "" };
  const dirty = files.some(file => file.content !== file.originalContent);
  const visibleFiles = useMemo(() => treeFiles.filter(file => file.path.toLowerCase().includes(filter.toLowerCase())), [treeFiles, filter]);
  const updateCode = (content: string) => setFiles(previous => previous.map(file => file.path === activePath ? { ...file, content } : file));

  const headers = (): Record<string, string> => {
    const value: Record<string, string> = { "Content-Type": "application/json" };
    try {
      const raw = sessionStorage.getItem("manus-cookie");
      if (raw) {
        const prefix = COOKIE_NAME + "=";
        const pair = raw.split(";").find(item => item.trim().startsWith(prefix));
        const token = pair?.trim().slice(prefix.length);
        if (token) value.Authorization = "Bearer " + token;
      }
    } catch { /* HttpOnly cookie remains the primary session path. */ }
    return value;
  };
  const openFile = async (path: string) => {
    setActivePath(path);
    setMobilePane("editor");
    if (files.some(file => file.path === path)) return;
    try {
      const response = await fetch("/api/ide/github?action=file&path=" + encodeURIComponent(path), { credentials: "include", headers: headers() });
      const payload = await response.json() as { content?: string; sha?: string; error?: { message?: string } };
      if (!response.ok) throw new Error(payload.error?.message || "Could not open repository file.");
      const content = payload.content || "";
      setFiles(previous => previous.some(file => file.path === path) ? previous : [...previous, { path, content, originalContent: content, sha: payload.sha || "", language: path.split(".").pop() || "text" }]);
    } catch (error) { setRepoError(error instanceof Error ? error.message : "Could not open repository file."); }
  };
  const loadRepository = async () => {
    setRepoLoading(true);
    setRepoError("");
    try {
      const response = await fetch("/api/ide/github?action=tree", { credentials: "include", headers: headers() });
      const payload = await response.json() as { files?: RepoEntry[]; baseSha?: string; error?: { message?: string } };
      if (!response.ok) throw new Error(payload.error?.message || "Could not load GitHub repository.");
      setTreeFiles(payload.files || []);
      setBaseSha(payload.baseSha || "");
      const first = payload.files?.find(file => file.path === "README.md") || payload.files?.[0];
      if (first && !activePath) void openFile(first.path);
    } catch (error) { setRepoError(error instanceof Error ? error.message : "GitHub connection failed."); }
    finally { setRepoLoading(false); }
  };
  useEffect(() => { void loadRepository(); }, []);
  const diffFor = (change: PendingChange) => {
    const oldText = files.find(file => file.path === change.path)?.content || "";
    const oldLines = change.operation === "create" ? [] : oldText.replace(/\n$/, "").split("\n");
    const newLines = change.operation === "delete" ? [] : change.content.replace(/\n$/, "").split("\n");
    return [
      "diff --git a/" + change.path + " b/" + change.path,
      "--- " + (change.operation === "create" ? "/dev/null" : "a/" + change.path),
      "+++ " + (change.operation === "delete" ? "/dev/null" : "b/" + change.path),
      "@@ -" + (oldLines.length ? "1," + oldLines.length : "0,0") + " +" + (newLines.length ? "1," + newLines.length : "0,0") + " @@",
      ...oldLines.map(line => "-" + line),
      ...newLines.map(line => "+" + line),
    ].join("\n");
  };
  const applyPatch = async () => {
    if (!pendingChanges.length || !baseSha || applyPending) return;
    setApplyPending(true);
    try {
      const response = await fetch("/api/ide/apply", {
        method: "POST", credentials: "include", headers: headers(),
        body: JSON.stringify({ branch: "feat/unified-ecosystem-control-center", baseSha, changes: pendingChanges, message: "Apply reviewed Sanddesk AI patch" }),
      });
      const payload = await response.json() as { commit?: string; url?: string; error?: { message?: string } };
      if (!response.ok) throw new Error(payload.error?.message || "GitHub rejected the patch.");
      setFiles(previous => {
        let next = [...previous];
        for (const change of pendingChanges) {
          if (change.operation === "delete") next = next.filter(file => file.path !== change.path);
          else {
            const updated: EditorFile = { path: change.path, content: change.content, originalContent: change.content, sha: "", language: change.path.split(".").pop() || "text" };
            next = next.some(file => file.path === change.path) ? next.map(file => file.path === change.path ? updated : file) : [...next, updated];
          }
        }
        return next;
      });
      setPendingChanges([]);
      setPatchSummary("");
      setPanel("assistant");
      setMessages(previous => [...previous, { role: "assistant", content: "Patch committed to the feature branch. Commit: " + (payload.commit || "unknown") }]);
      await loadRepository();
    } catch (error) { setRepoError(error instanceof Error ? error.message : "Patch could not be applied."); }
    finally { setApplyPending(false); }
  };
  const discardPatch = () => { setPendingChanges([]); setPatchSummary(""); setPanel("assistant"); };

  const runTerminal = () => {
    const command = terminalCommand.trim();
    if (!command || terminalPending) return;
    setTerminalPending(true);
    setTerminalOutput("$ " + command + "\nConnecting to isolated Vercel Sandbox…");
    void (async () => {
      try {
        const response = await fetch("/api/ide/terminal", {
          method: "POST", credentials: "include", headers: headers(),
          body: JSON.stringify({ command }),
        });
        const payload = await response.json() as { exitCode?: number; stdout?: string; stderr?: string; truncated?: boolean; error?: { message?: string } };
        if (!response.ok) throw new Error(payload.error?.message || "Terminal request failed.");
        setTerminalOutput("$ " + command + "\n" + (payload.stdout || "") + (payload.stderr ? "\n[stderr]\n" + payload.stderr : "") + "\n[exit code " + payload.exitCode + "]" + (payload.truncated ? "\n[output truncated]" : ""));
      } catch (error) {
        setTerminalOutput("$ " + command + "\nTerminal error: " + (error instanceof Error ? error.message : "Unknown error"));
      } finally { setTerminalPending(false); }
    })();
  };

  const sendPrompt = () => {
    const value = prompt.trim();
    if (!value || aiPending) return;
    setMessages(previous => [...previous, { role: "user", content: value }]);
    setPrompt("");
    setAiPending(true);
    void (async () => {
      try {
        if (mode === "agent") {
          if (!baseSha || !files.length) throw new Error("Load the GitHub repository and open at least one file first.");
          const response = await fetch("/api/ai/patch", {
            method: "POST", credentials: "include", headers: headers(),
            body: JSON.stringify({ prompt: value, baseSha, files: files.slice(0, 12).map(file => ({ path: file.path, content: file.content })) }),
          });
          const payload = await response.json() as { summary?: string; changes?: PendingChange[]; error?: { message?: string } };
          if (!response.ok) throw new Error(payload.error?.message || "AI patch request failed.");
          setPatchSummary(payload.summary || "Review the proposed changes.");
          setPendingChanges(payload.changes || []);
          setPanel("review");
          setMessages(previous => [...previous, { role: "assistant", content: (payload.summary || "Patch proposal ready.") + "\n" + (payload.changes?.length || 0) + " file changes prepared. Review the diff before applying. Nothing has been committed yet." }]);
        } else {
          const response = await fetch("/api/ai/chat", {
            method: "POST", credentials: "include", headers: headers(),
            body: JSON.stringify({ prompt: value, code: activeFile.content, filePath: activeFile.path, mode }),
          });
          const payload = await response.json() as { answer?: string; error?: { message?: string } };
          if (!response.ok) throw new Error(payload.error?.message || "AI request failed.");
          setMessages(previous => [...previous, { role: "assistant", content: payload.answer || "AI returned an empty response." }]);
        }
      } catch (error) {
        setMessages(previous => [...previous, { role: "assistant", content: "Request failed: " + (error instanceof Error ? error.message : "Unknown error") }]);
      } finally { setAiPending(false); }
    })();
  };
  const copyLast = async () => {
    const last = [...messages].reverse().find(message => message.role === "assistant");
    if (!last) return;
    await navigator.clipboard.writeText(last.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  return (
    <main className="ide-shell">
      <header className="ide-topbar">
        <div className="ide-brand"><button className="ide-icon-button" onClick={() => setLocation("/")} aria-label="Back to home"><ArrowLeft size={16}/></button><span className="ide-brand-mark"><Code2 size={17}/></span><strong>SANDDESK</strong><span className="ide-brand-divider">/</span><span className="ide-brand-product">AI CODE</span></div>
        <div className="ide-project"><Folder size={14}/><span>Sanddesk-OS</span><ChevronDown size={13}/><span className="ide-branch"><GitBranch size={13}/> feat/unified-ecosystem-control-center</span></div>
        <div className="ide-top-actions"><span className="ide-preview"><CircleDot size={8}/> PREVIEW</span><button className="ide-icon-button" aria-label="Settings"><Settings2 size={16}/></button><button className="ide-avatar">OS</button></div>
      </header>
      <div className="ide-mobile-tabs"><button className={mobilePane==="files"?"active":""} onClick={()=>setMobilePane("files")}><FolderOpen size={14}/> Files</button><button className={mobilePane==="editor"?"active":""} onClick={()=>setMobilePane("editor")}><Code2 size={14}/> Editor</button><button className={mobilePane==="ai"?"active":""} onClick={()=>setMobilePane("ai")}><Sparkles size={14}/> AI</button></div>
      <div className="ide-workspace">
        <aside className={`ide-explorer ${mobilePane==="files"?"mobile-active":""}`}>
          <div className="ide-panel-title"><span>EXPLORER · GITHUB</span><div><button className="ide-mini-button" onClick={() => void loadRepository()} title="Refresh repository"><RefreshCw size={14}/></button></div></div>
          <div className="ide-tree-root"><ChevronDown size={13}/><FolderOpen size={14}/> SAN DDESK WORKSPACE</div>
          <label className="ide-search"><Search size={13}/><input value={filter} onChange={event=>setFilter(event.target.value)} placeholder="Filter files"/></label>
          <div className="ide-file-list">{visibleFiles.map(file=><button key={file.path} className={activePath===file.path?"selected":""} onClick={()=>void openFile(file.path)}><FileCode2 size={14}/><span>{file.path}</span>{files.some(open=>open.path===file.path&&open.content!==open.originalContent)&&<i/>}</button>)}</div>{repoLoading&&<div className="ide-repo-message">Loading GitHub repository…</div>}{repoError&&<div className="ide-repo-error"><AlertCircle size={12}/>{repoError}</div>}
          <div className="ide-explorer-footer"><GitBranch size={13}/> {treeFiles.length} files <span>{dirty?"Modified":"Synced"}</span></div>
        </aside>
        <section className={`ide-editor-column ${mobilePane==="editor"?"mobile-active":""}`}>
          <div className="ide-tabs"><div className="ide-file-tab"><FileCode2 size={14}/>{activeFile.path.split("/").pop()}{activeFile.content!==activeFile.originalContent&&<i/>}<button onClick={()=>setActivePath(files[0]?.path ?? "")} aria-label="Close tab"><X size={12}/></button></div><div className="ide-editor-actions"><span>{activeFile.language.toUpperCase()}</span><button title="Run checks in isolated sandbox" onClick={()=>setPanel("terminal")}><Play size={13}/></button><button title="Maximize editor"><Maximize2 size={13}/></button></div></div>
          <div className="ide-editor-meta"><span>{activeFile.path}</span><span>UTF-8&nbsp; · &nbsp;LF&nbsp; · &nbsp;{activeFile.content.split("\n").length} lines</span></div>
          <div className="ide-code-area"><div className="ide-line-numbers">{activeFile.content.split("\n").map((_, index)=><span key={index}>{index+1}</span>)}</div><textarea aria-label="Code editor" spellCheck={false} value={activeFile.content} onChange={event=>updateCode(event.target.value)} /></div>
          <div className="ide-bottom-panel"><div className="ide-bottom-tabs"><button className={panel==="assistant"?"active":""} onClick={()=>setPanel("assistant")}><MessageSquare size={13}/> PROBLEMS</button><button className={panel==="terminal"?"active":""} onClick={()=>setPanel("terminal")}><Terminal size={13}/> TERMINAL</button><button className={panel==="review"?"active":""} onClick={()=>setPanel("review")}><GitPullRequest size={13}/> REVIEW {pendingChanges.length?`(${pendingChanges.length})`:""}</button><button className="ide-collapse" onClick={()=>setPanel(panel==="terminal"?"assistant":"terminal")}><ArrowDown size={13}/></button></div><div className="ide-bottom-content">{panel==="terminal"?<div className="ide-terminal-panel"><pre>{terminalOutput}</pre><form onSubmit={event=>{event.preventDefault();runTerminal();}}><span>$</span><input value={terminalCommand} onChange={event=>setTerminalCommand(event.target.value)} placeholder="Enter a shell command…" disabled={terminalPending}/><button type="submit" disabled={!terminalCommand.trim()||terminalPending}>{terminalPending?"Running…":"Run"}</button></form></div>:panel==="review"?<div className="ide-review-panel"><strong>{patchSummary || "No patch awaiting review"}</strong>{pendingChanges.length>0&&<><pre className="ide-diff-view">{pendingChanges.map(change=>diffFor(change)).join("\n\n")}</pre><div className="ide-review-actions"><button onClick={discardPatch} disabled={applyPending}>Discard</button><button onClick={()=>void applyPatch()} disabled={applyPending}><Check size={13}/>{applyPending?"Applying…":"Apply reviewed patch"}</button></div></>}</div>:<><span className="ide-muted">GitHub repository connected</span> · Agent changes require review before Apply.</>}</div></div>
          <div className="ide-statusbar"><span><GitBranch size={12}/> feat/unified-ecosystem-control-center</span><span>{dirty?"● Unsaved local edits":"No local edits"}</span><span>Ln 1, Col 1</span><span>{activeFile.language}</span></div>
        </section>
        <aside className={`ide-assistant ${mobilePane==="ai"?"mobile-active":""}`}>
          <div className="ide-assistant-header"><div><Sparkles size={16}/><strong>AI ASSISTANT</strong></div><button className="ide-mini-button" title="Clear chat" onClick={()=>setMessages([])}><X size={14}/></button></div>
          <div className="ide-mode-switch"><button className={mode==="agent"?"active":""} onClick={()=>setMode("agent")}><Bot size={13}/> Agent</button><button className={mode==="copilot"?"active":""} onClick={()=>setMode("copilot")}><Code2 size={13}/> Copilot</button></div>
          <div className="ide-mode-description">{mode==="agent"?"Plan multi-file changes and request reviewable unified diffs.":"Explain, complete and refactor the active code selection."}</div>
          <div className="ide-chat-scroll">{messages.length===0?<div className="ide-ai-empty"><span className="ide-ai-orb"><Sparkles size={20}/></span><strong>{mode==="agent"?"What should we build?":"What are you coding?"}</strong><p>{mode==="agent"?"Open repository files, describe the change, then review the generated diff before applying.":"Ask for an explanation, code completion or a focused refactor."}</p><div className="ide-prompts"><button onClick={()=>setPrompt("Review opened files and identify correctness, security and maintainability issues.")}>Review this file</button><button onClick={()=>setPrompt("Explain this code and suggest a cleaner implementation.")}>Explain this code</button><button onClick={()=>setPrompt("Refactor the opened files safely and return a minimal patch.")}>Refactor with a diff</button></div></div>:messages.map((message,index)=><article key={index} className={`ide-message ${message.role}`}><div className="ide-message-label">{message.role==="user"?"YOU":"SANDDESK AI"}</div><pre>{message.content}</pre></article>)}{aiPending&&<div className="ide-thinking"><span/><span/><span/> AI is thinking</div>}</div>
          <form className="ide-prompt-box" onSubmit={event=>{event.preventDefault();sendPrompt();}}><textarea value={prompt} onChange={event=>setPrompt(event.target.value)} placeholder={mode==="agent"?"Describe a repository change...":"Ask Copilot about this code..."} rows={3}/><div><span>Context: {files.length} opened file(s)</span><button type="submit" disabled={!prompt.trim()||aiPending}><Send size={14}/></button></div></form>
          <div className="ide-ai-footer"><span>Agent patches are not committed until you review and apply them.</span><button onClick={copyLast} disabled={!messages.some(message=>message.role==="assistant")}><Copy size={12}/>{copied?"Copied":"Copy response"}</button></div>
        </aside>
      </div>
      <footer className="ide-global-footer"><span>Sanddesk AI Code Editor</span><span>Hybrid workspace · Agent + Copilot</span></footer>
    </main>
  );
}
