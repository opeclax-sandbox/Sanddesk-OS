import { useMemo, useState } from "react";
import {
  Activity, ArrowDown, ArrowLeft, ArrowRight, Bot, Check, ChevronDown, CircleDot,
  Code2, Copy, File, FileCode2, FileJson, FilePlus2, Folder, FolderOpen,
  GitBranch, Maximize2, Menu, MessageSquare, Play, Plus, Search, Send,
  Settings2, Sparkles, Terminal, X,
} from "lucide-react";
import { useLocation } from "wouter";
import { COOKIE_NAME } from "@shared/const";
import "./CodeEditor.css";

type EditorFile = { path: string; content: string; language: string };
const seedFiles: EditorFile[] = [
  { path: "src/App.tsx", language: "tsx", content: 'import { useState } from "react";\n\nexport default function App() {\n  const [ready, setReady] = useState(false);\n\n  return (\n    <main className="app-shell">\n      <h1>Sanddesk workspace</h1>\n      <button onClick={() => setReady(true)}>\n        {ready ? "Workspace ready" : "Initialize workspace"}\n      </button>\n    </main>\n  );\n}\n' },
  { path: "src/styles.css", language: "css", content: '.app-shell {\n  min-height: 100vh;\n  display: grid;\n  place-items: center;\n  background: #080808;\n  color: #f5f5f5;\n}\n' },
  { path: "package.json", language: "json", content: '{\n  "name": "sanddesk-workspace",\n  "private": true,\n  "scripts": {\n    "dev": "vite",\n    "build": "vite build",\n    "test": "vitest run"\n  }\n}\n' },
  { path: "README.md", language: "markdown", content: '# Sanddesk workspace\n\nA hybrid AI coding workspace.\n\n- Explore source files\n- Ask AI Agent for a reviewed patch\n- Use Copilot for focused code help\n' },
];

type ChatMessage = { role: "user" | "assistant"; content: string };
export default function CodeEditor() {
  const [, setLocation] = useLocation();
  const [files, setFiles] = useState(seedFiles);
  const [activePath, setActivePath] = useState(seedFiles[0].path);
  const [mode, setMode] = useState<"agent" | "copilot">("agent");
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [panel, setPanel] = useState<"assistant" | "terminal">("assistant");
  const [filter, setFilter] = useState("");
  const [mobilePane, setMobilePane] = useState<"files" | "editor" | "ai">("editor");
  const [copied, setCopied] = useState(false);
  const [aiPending, setAiPending] = useState(false);
  const activeFile = files.find(file => file.path === activePath) ?? files[0];
  const dirty = files.some((file, index) => file.content !== seedFiles.find(seed => seed.path === file.path)?.content);
  const visibleFiles = useMemo(() => files.filter(file => file.path.toLowerCase().includes(filter.toLowerCase())), [files, filter]);
  const updateCode = (content: string) => setFiles(previous => previous.map(file => file.path === activePath ? { ...file, content } : file));
  const sendPrompt = () => {
    const value = prompt.trim();
    if (!value || aiPending) return;
    setMessages(previous => [...previous, { role: "user", content: value }]);
    setPrompt("");
    setAiPending(true);
    void (async () => {
      try {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        try {
          const raw = sessionStorage.getItem("manus-cookie");
          if (raw) {
            const prefix = COOKIE_NAME + "=";
            const pair = raw.split(";").find(item => item.trim().startsWith(prefix));
            const token = pair?.trim().slice(prefix.length);
            if (token) headers.Authorization = "Bearer " + token;
          }
        } catch { /* Cookie session remains the primary auth path. */ }
        const response = await fetch("/api/ai/chat", {
          method: "POST",
          credentials: "include",
          headers,
          body: JSON.stringify({ prompt: value, code: activeFile.content, filePath: activeFile.path, mode }),
        });
        const payload = await response.json() as { answer?: string; error?: { message?: string } };
        if (!response.ok) throw new Error(payload.error?.message || "Request failed (" + response.status + ")");
        setMessages(previous => [...previous, { role: "assistant", content: payload.answer || "AI returned an empty response." }]);
      } catch (error) {
        setMessages(previous => [...previous, { role: "assistant", content: "AI request failed: " + (error instanceof Error ? error.message : "Unknown error") }]);
      } finally {
        setAiPending(false);
      }
    })();
  };
  const copyLast = async () => {
    const last = [...messages].reverse().find(message => message.role === "assistant");
    if (!last) return;
    await navigator.clipboard.writeText(last.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  const addFile = () => {
    const path = `src/new-file-${files.length + 1}.ts`;
    setFiles(previous => [...previous, { path, language: "typescript", content: "// Start writing here\n" }]);
    setActivePath(path);
    setMobilePane("editor");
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
          <div className="ide-panel-title"><span>EXPLORER</span><div><button className="ide-mini-button" onClick={addFile} title="New file"><FilePlus2 size={14}/></button><button className="ide-mini-button" title="More actions"><Plus size={14}/></button></div></div>
          <div className="ide-tree-root"><ChevronDown size={13}/><FolderOpen size={14}/> SAN DDESK WORKSPACE</div>
          <label className="ide-search"><Search size={13}/><input value={filter} onChange={event=>setFilter(event.target.value)} placeholder="Filter files"/></label>
          <div className="ide-file-list">{visibleFiles.map(file=><button key={file.path} className={activePath===file.path?"selected":""} onClick={()=>{setActivePath(file.path);setMobilePane("editor");}}>{file.language==="json"?<FileJson size={14}/>:file.language==="markdown"?<File size={14}/>:<FileCode2 size={14}/>}<span>{file.path}</span>{file.content!==seedFiles.find(seed=>seed.path===file.path)?.content&&<i/>}</button>)}</div>
          <div className="ide-explorer-footer"><GitBranch size={13}/> Working tree <span>{dirty?"Modified":"Clean"}</span></div>
        </aside>
        <section className={`ide-editor-column ${mobilePane==="editor"?"mobile-active":""}`}>
          <div className="ide-tabs"><div className="ide-file-tab"><FileCode2 size={14}/>{activeFile.path.split("/").pop()}{activeFile.content!==seedFiles.find(seed=>seed.path===activePath)?.content&&<i/>}<button onClick={()=>setActivePath(seedFiles[0].path)} aria-label="Close tab"><X size={12}/></button></div><div className="ide-editor-actions"><span>{activeFile.language.toUpperCase()}</span><button title="Run preview (not connected)" onClick={()=>setPanel("terminal")}><Play size={13}/></button><button title="Maximize editor"><Maximize2 size={13}/></button></div></div>
          <div className="ide-editor-meta"><span>{activeFile.path}</span><span>UTF-8&nbsp; · &nbsp;LF&nbsp; · &nbsp;{activeFile.content.split("\n").length} lines</span></div>
          <div className="ide-code-area"><div className="ide-line-numbers">{activeFile.content.split("\n").map((_, index)=><span key={index}>{index+1}</span>)}</div><textarea aria-label="Code editor" spellCheck={false} value={activeFile.content} onChange={event=>updateCode(event.target.value)} /></div>
          <div className="ide-bottom-panel"><div className="ide-bottom-tabs"><button className={panel==="assistant"?"active":""} onClick={()=>setPanel("assistant")}><MessageSquare size={13}/> PROBLEMS</button><button className={panel==="terminal"?"active":""} onClick={()=>setPanel("terminal")}><Terminal size={13}/> TERMINAL</button><button onClick={()=>setPanel("assistant")}><Activity size={13}/> OUTPUT</button><button className="ide-collapse" onClick={()=>setPanel(panel==="assistant"?"terminal":"assistant")}><ArrowDown size={13}/></button></div><div className="ide-bottom-content">{panel==="terminal"?<><span className="ide-muted">$</span> Terminal adapter is not connected. No shell commands were executed.</>:<><span className="ide-muted">No diagnostics</span> · Save and run checks after connecting a repository runtime.</>}</div></div>
          <div className="ide-statusbar"><span><GitBranch size={12}/> feat/unified-ecosystem-control-center</span><span>{dirty?"● Unsaved local edits":"No local edits"}</span><span>Ln 1, Col 1</span><span>{activeFile.language}</span></div>
        </section>
        <aside className={`ide-assistant ${mobilePane==="ai"?"mobile-active":""}`}>
          <div className="ide-assistant-header"><div><Sparkles size={16}/><strong>AI ASSISTANT</strong></div><button className="ide-mini-button" title="Clear chat" onClick={()=>setMessages([])}><X size={14}/></button></div>
          <div className="ide-mode-switch"><button className={mode==="agent"?"active":""} onClick={()=>setMode("agent")}><Bot size={13}/> Agent</button><button className={mode==="copilot"?"active":""} onClick={()=>setMode("copilot")}><Code2 size={13}/> Copilot</button></div>
          <div className="ide-mode-description">{mode==="agent"?"Plan multi-file changes and request reviewable unified diffs.":"Explain, complete and refactor the active code selection."}</div>
          <div className="ide-chat-scroll">{messages.length===0?<div className="ide-ai-empty"><span className="ide-ai-orb"><Sparkles size={20}/></span><strong>{mode==="agent"?"What should we build?":"What are you coding?"}</strong><p>{mode==="agent"?"Describe a task. The agent will inspect the active file context and propose a plan and patch for review.":"Ask for an explanation, code completion or a focused refactor."}</p><div className="ide-prompts"><button onClick={()=>setPrompt("Review this file and identify correctness, security and maintainability issues.")}>Review this file</button><button onClick={()=>setPrompt("Explain this code and suggest a cleaner implementation.")}>Explain this code</button><button onClick={()=>setPrompt("Propose a safe refactor and return a unified diff.")}>Refactor with a diff</button></div></div>:messages.map((message,index)=><article key={index} className={`ide-message ${message.role}`}><div className="ide-message-label">{message.role==="user"?"YOU":"SANDDESK AI"}</div><pre>{message.content}</pre></article>)}{aiPending&&<div className="ide-thinking"><span/><span/><span/> AI is thinking</div>}</div>
          <form className="ide-prompt-box" onSubmit={event=>{event.preventDefault();sendPrompt();}}><textarea value={prompt} onChange={event=>setPrompt(event.target.value)} placeholder={mode==="agent"?"Describe a feature or change...":"Ask Copilot about this code..."} rows={3}/><div><span>Context: {activeFile.path}</span><button type="submit" disabled={!prompt.trim()||aiPending}><Send size={14}/></button></div></form>
          <div className="ide-ai-footer"><span>AI calls require a signed-in session and Manus AI provider configuration.</span><button onClick={copyLast} disabled={!messages.some(message=>message.role==="assistant")}><Copy size={12}/>{copied?"Copied":"Copy response"}</button></div>
        </aside>
      </div>
      <footer className="ide-global-footer"><span>Sanddesk AI Code Editor</span><span>Hybrid workspace · Agent + Copilot</span></footer>
    </main>
  );
}
