import { ChangeEvent, Dispatch, FormEvent, KeyboardEvent, SetStateAction, useEffect, useRef, useState } from "react";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal as XTerm } from "@xterm/xterm";
import {
  AppWindow,
  ArrowLeft,
  Bell,
  Calculator,
  ChevronRight,
  ChevronUp,
  Download,
  FilePlus,
  FileText,
  Folder,
  FolderPlus,
  Github,
  HeartPulse,
  BookOpen,
  Maximize2,
  Mic,
  Minimize2,
  Monitor,
  MoreHorizontal,
  Pencil,
  Search,
  Settings,
  Sparkles,
  Square,
  Terminal as TerminalIcon,
  Trash2,
  Upload,
  Volume2,
  X,
} from "lucide-react";

function playUiSound(kind: "open" | "action" | "close") {
  const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return;
  const context = new AudioContextClass();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const frequency = kind === "open" ? 520 : kind === "close" ? 180 : 340;
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(frequency, context.currentTime);
  gain.gain.setValueAtTime(0.035, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.08);
  oscillator.connect(gain); gain.connect(context.destination); oscillator.start(); oscillator.stop(context.currentTime + 0.08);
}

function XTermSurface({ entries, setEntries }: { entries: ExplorerEntry[]; setEntries: Dispatch<SetStateAction<ExplorerEntry[]>> }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const commandRef = useRef("");
  const historyRef = useRef<string[]>([]);
  const historyIndexRef = useRef(-1);
  const currentPathRef = useRef("/home/ubuntu");
  const entriesRef = useRef(entries);
  useEffect(() => { entriesRef.current = entries; }, [entries]);

  useEffect(() => {
    if (!hostRef.current) return;
    const terminal = new XTerm({ cursorBlink: true, convertEol: true, scrollback: 1000, fontSize: 15, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", theme: { background: "#060606", foreground: "#dedde1", cursor: "#ffffff", selectionBackground: "#3b4252" } });
    const fit = new FitAddon();
    terminal.loadAddon(fit); terminal.open(hostRef.current); fit.fit();
    const prompt = "[opeclax] sandbox $ ";
    const realEndpoint = import.meta.env.VITE_OPENCLAW_TERMINAL_WS as string | undefined;
    const socket = realEndpoint ? new WebSocket(realEndpoint) : null;
    if (socket) {
      terminal.write("[openclaw] connecting to real sandbox...\r\n");
      socket.onopen = () => { fit.fit(); socket.send(JSON.stringify({ type: "resize", cols: terminal.cols, rows: terminal.rows })); };
      socket.onmessage = (event) => { try { const message = JSON.parse(event.data as string); if (message.type === "output") terminal.write(message.data); } catch { terminal.write("\r\n[invalid websocket message]\r\n"); } };
      socket.onclose = () => terminal.write("\r\n[real sandbox connection closed]\r\n");
    } else terminal.write(prompt);
    const writeResult = (value: string) => { if (value) terminal.write(`\r\n${value.replace(/\n/g, "\r\n")}`); terminal.write(`\r\n${prompt}`); };
    const run = (raw: string) => {
      const value = raw.trim();
      if (!value) { terminal.write(`\r\n${prompt}`); return; }
      historyRef.current = [...historyRef.current, value]; historyIndexRef.current = -1;
      const [name, ...args] = value.split(" "); let result = "";
      if (name === "clear") { terminal.clear(); terminal.write(prompt); return; }
      if (name === "help") result = "xterm.js mock mode\nCore: clear, date, echo, help, history, ls, mkdir, neofetch, pwd, rm, status, tailscale, touch, uname, whoami\nDev tools: apt, docker, git, node, npm, python3, pip, curl, wget\nTerminal: top, htop, vim, nano, tmux";
      else if (name === "ls") result = entriesRef.current.filter((entry) => entry.path.startsWith(`${currentPathRef.current}/`) && entry.path.slice(currentPathRef.current.length + 1).indexOf("/") === -1).map((entry) => entry.name).join("  ") || "(empty)";
      else if (name === "pwd") result = currentPathRef.current;
      else if (name === "whoami") result = "opeclax";
      else if (name === "uname") result = "OpenClaw Sandbox 1.0.0 linux-aarch64";
      else if (name === "date") result = new Intl.DateTimeFormat("vi-VN", { dateStyle: "full", timeStyle: "medium" }).format(new Date());
      else if (name === "echo") result = args.join(" ");
      else if (name === "history") result = historyRef.current.map((item, index) => `${index + 1}  ${item}`).join("\n");
      else if (name === "status") result = "OpenClaw Sandbox · READY\nMode: xterm.js mock\nBackend: safe local simulation";
      else if (name === "tailscale") result = "Tailscale is not connected\nBackendState: NeedsLogin";
      else if (name === "mkdir") { const folder = args[0] || `new-folder-${entriesRef.current.length}`; setEntries((previous) => [...previous, { name: folder, kind: "folder", path: `${currentPathRef.current}/${folder}` }]); result = `created directory: ${currentPathRef.current}/${folder}`; }
      else if (name === "touch") { const file = args[0] || `new-file-${entriesRef.current.length}.txt`; setEntries((previous) => [...previous, { name: file, kind: "file", path: `${currentPathRef.current}/${file}`, size: "0 KB" }]); result = `created file: ${currentPathRef.current}/${file}`; }
      else if (name === "rm") { const target = args[0]; setEntries((previous) => previous.filter((entry) => !(entry.name === target && entry.path.startsWith(`${currentPathRef.current}/`)))); result = target ? `removed: ${currentPathRef.current}/${target}` : "rm: missing operand"; }
      else if (name === "cd") { const target = args[0] || "/home/ubuntu"; currentPathRef.current = target.startsWith("/") ? target : `${currentPathRef.current}/${target}`; result = currentPathRef.current; }
      else if (name === "apt") {
        const action = args[0] || "help";
        if (action === "update") result = "Hit:1 http://archive.ubuntu.com/ubuntu noble InRelease\nReading package lists... Done\nAll packages are up to date.";
        else if (action === "install") result = `Reading package lists... Done\nBuilding dependency tree... Done\nThe following NEW packages will be installed: ${args.slice(1).join(" ") || "curl"}\n0 upgraded, 1 newly installed, 0 to remove.\nMock install complete.`;
        else if (action === "list") result = "Listing...\nbash/noble 5.2\ncurl/noble 8.5\ngit/noble 2.43\npython3/noble 3.12";
        else result = "Usage: apt update | apt install <package> | apt list";
      }
      else if (name === "docker") {
        const action = args[0] || "help";
        if (action === "ps") result = "CONTAINER ID   IMAGE                 STATUS\nopenclaw01     openclaw-sandbox      Up 4 minutes";
        else if (action === "images") result = "REPOSITORY          TAG       SIZE\nopenclaw-sandbox     latest    214MB\nubuntu              24.04     78MB";
        else if (action === "run") result = `Unable to find image locally: ${args[1] || "ubuntu:24.04"}\nMock pull complete.\nContainer started in safe simulation mode.`;
        else if (action === "build") result = "[+] Building 2.1s (5/5) FINISHED\n => exporting to image\n => naming to openclaw-sandbox:latest";
        else result = "Docker mock: ps | images | run <image> | build -t <name> .";
      }
      else if (name === "git") {
        const action = args[0] || "status";
        if (action === "status") result = "On branch main\nYour branch is up to date with 'origin/main'.\nworking tree clean";
        else if (action === "log") result = "commit 29418f5 (HEAD -> main)\nAuthor: opeclax\n    Add xterm terminal and optional sandbox runtime";
        else if (action === "branch") result = "* main\n  feature/openclaw-terminal";
        else if (action === "clone") result = `Cloning into '${args[1] || "project"}'...\nremote: Mock repository ready\nReceiving objects: 100% (42/42), done.`;
        else if (action === "pull") result = "Already up to date. (mock)";
        else result = "git mock: status | log | branch | clone <url> | pull";
      }
      else if (name === "python3") result = args[0] === "--version" ? "Python 3.12.3" : "Python mock shell ready. Try: python3 --version";
      else if (name === "node") result = args[0] === "--version" ? "v22.14.0" : "Node.js mock runtime ready.";
      else if (name === "npm") result = args[0] === "--version" ? "10.9.2" : "npm mock: install | run dev | test";
      else if (name === "pip") result = args[0] === "--version" ? "pip 24.0 from /usr/lib/python3/dist-packages" : "pip mock: install <package>";
      else if (name === "curl" || name === "wget") result = `${name}: fetched ${args[0] || "https://example.com"} (mock response 200 OK)`;
      else if (name === "top" || name === "htop") result = "Tasks: 18 total, 1 running, 17 sleeping\nCPU: 12.4%  MEM: 384M / 512M\nPID   USER      COMMAND\n1     opeclax   bash\n42    opeclax   node sanddesk";
      else if (name === "vim" || name === "nano") result = `${name}: ${args[0] || "new-file.txt"}\n[Mock editor] Type :q to leave this preview.`;
      else if (name === "tmux") result = "[openclaw] new tmux session 0 · mock attached\nUse tmux detach to leave the session.";
      else if (name === "neofetch") result = "   ____       opeclax sandbox\n  / __ \\      xterm.js mock\n | |  | |     linux-aarch64\n  \\____/      status: ready";
      else result = `bash: ${name}: command not found`;
      writeResult(result);
    };
    const subscription = terminal.onData((data) => {
      if (socket) { if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "input", data })); return; }
      if (data === "\r") { run(commandRef.current); commandRef.current = ""; playUiSound("action"); }
      else if (data === "\u007f") { if (commandRef.current) { commandRef.current = commandRef.current.slice(0, -1); terminal.write("\b \b"); } }
      else if (data === "\u0003") { commandRef.current = ""; terminal.write("^C\r\n" + prompt); }
      else if (data === "\u001b[A") { const previous = historyRef.current[historyRef.current.length - 1] || ""; commandRef.current = previous; terminal.write(`\r${prompt}${previous}`); }
      else if (data.length === 1 && data >= " ") { commandRef.current += data; terminal.write(data); }
    });
    const resize = () => { fit.fit(); if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "resize", cols: terminal.cols, rows: terminal.rows })); }; window.addEventListener("resize", resize);
    return () => { subscription.dispose(); window.removeEventListener("resize", resize); socket?.close(); terminal.dispose(); };
  }, []);
  return <div className="xterm-surface" ref={hostRef} aria-label="xterm.js OpenClaw Sandbox terminal" />;
}

type AppIcon = typeof TerminalIcon;
type DesktopApp = { name: string; icon: AppIcon };
type ExplorerEntry = { name: string; kind: "folder" | "file"; path: string; size?: string };

const apps: DesktopApp[] = [
  { name: "Terminal", icon: TerminalIcon }, { name: "Files", icon: Folder }, { name: "Code", icon: Github }, { name: "Settings", icon: Settings },
  { name: "App Store", icon: AppWindow }, { name: "Calculator", icon: Calculator }, { name: "Docume...", icon: FileText }, { name: "Google", icon: Search },
  { name: "Firefox", icon: Search },
  { name: "GIMP", icon: Pencil }, { name: "Image Vi...", icon: Search }, { name: "System ...", icon: HeartPulse }, { name: "Text Editor", icon: Pencil }, { name: "XEyes", icon: MoreHorizontal },
];

const initialEntries: ExplorerEntry[] = [
  { name: "Desktop", kind: "folder", path: "/home/ubuntu/Desktop" }, { name: "Downloads", kind: "folder", path: "/home/ubuntu/Downloads" },
  { name: "sanddesk", kind: "folder", path: "/home/ubuntu/sanddesk" }, { name: "workspace", kind: "folder", path: "/home/ubuntu/workspace" },
  { name: "README.md", kind: "file", path: "/home/ubuntu/README.md", size: "2 KB" }, { name: "package.json", kind: "file", path: "/home/ubuntu/package.json", size: "3 KB" },
];

type GoogleResult = { title: string; domain: string; url: string; snippet: string };
type GoogleMockResponse = { answer: string; results: GoogleResult[] };
type GoogleSearchHistoryItem = { query: string; searchedAt: string };
const GOOGLE_HISTORY_KEY = "sanddesk.google.search-history";

function getGoogleMockResponse(query: string): GoogleMockResponse {
  const normalized = query.toLowerCase();
  if (normalized.includes("tailscale") || normalized.includes("vpn")) return {
    answer: "Tailscale tạo một mạng riêng được mã hóa giữa các thiết bị. Trong Sanddesk, khu vực Tailscale hiện chỉ là dữ liệu mô phỏng an toàn và chưa kết nối tailnet thật.",
    results: [
      { title: "Tailscale là gì?", domain: "tailscale.com", url: "https://tailscale.com/kb", snippet: "Tìm hiểu tailnet, thiết bị, ACL và cách kết nối các máy trong một mạng riêng." },
      { title: "Kiểm tra trạng thái Tailscale trong sandbox", domain: "sanddesk.local", url: "mock://sanddesk/tailscale", snippet: "Trạng thái mô phỏng: BackendState NeedsLogin · Chưa có peer khả dụng." },
      { title: "Bảo mật khi dùng mạng riêng", domain: "security.example", url: "mock://security/private-network", snippet: "Luôn kiểm tra thiết bị và quyền truy cập trước khi chia sẻ dịch vụ nội bộ." },
    ],
  };
  if (normalized.includes("openclaw") || normalized.includes("sandbox") || normalized.includes("terminal")) return {
    answer: "OpenClaw Sandbox trong Sanddesk là terminal mô phỏng có prompt [opeclax] sandbox $. Các lệnh mkdir, touch, rm, cd và ls dùng filesystem ảo được chia sẻ với File Explorer.",
    results: [
      { title: "OpenClaw Sandbox · hướng dẫn nhanh", domain: "sanddesk.local", url: "mock://sanddesk/openclaw", snippet: "Dùng help để xem lệnh, mkdir/touch để tạo mục và mở Files để xem trạng thái filesystem." },
      { title: "Terminal mock an toàn là gì?", domain: "docs.example", url: "mock://docs/mock-terminal", snippet: "Mô phỏng chỉ hiển thị output, không cài package, chạy Docker hoặc thay đổi file thật." },
      { title: "Xterm.js interactive terminal", domain: "xtermjs.org", url: "https://xtermjs.org/", snippet: "Terminal frontend chạy trong trình duyệt với keyboard input, scrollback và resize." },
    ],
  };
  if (normalized.includes("responsive") || normalized.includes("mobile") || normalized.includes("điện thoại") || normalized.includes("màn hình")) return {
    answer: "Sanddesk dùng bố cục responsive: lưới ứng dụng, cửa sổ và dock tự co giãn theo chiều rộng, chiều cao, safe area và hướng màn hình của thiết bị.",
    results: [
      { title: "Thiết kế responsive cho mọi màn hình", domain: "web.dev", url: "https://web.dev/responsive-web-design-basics/", snippet: "Dùng layout linh hoạt, viewport units, media queries và vùng chạm phù hợp trên mobile." },
      { title: "Sanddesk device layout", domain: "sanddesk.local", url: "mock://sanddesk/responsive", snippet: "Điện thoại, tablet và desktop dùng chung giao diện nhưng tự thay đổi kích thước cửa sổ và dock." },
      { title: "Safe area trên thiết bị di động", domain: "developer.mozilla.org", url: "https://developer.mozilla.org/docs/Web/CSS/env", snippet: "env(safe-area-inset-*) giúp nội dung không bị che bởi tai thỏ hoặc thanh điều hướng." },
    ],
  };
  return {
    answer: `Google mô phỏng đã tìm thấy các nguồn liên quan đến “${query}”. Đây là phần tóm tắt an toàn trong Sanddesk; không có yêu cầu nào được gửi đến Google thật.`,
    results: [
      { title: `${query} · tổng quan`, domain: "sanddesk.local", url: "mock://sanddesk/search", snippet: "Kết quả mô phỏng được tạo để minh họa cách tìm kiếm, đọc và xem nguồn tham khảo." },
      { title: "Cách đánh giá thông tin trên web", domain: "support.example", url: "mock://support/research", snippet: "So sánh nhiều nguồn, xem ngày cập nhật và kiểm tra thông tin quan trọng trước khi sử dụng." },
      { title: "Tìm hiểu thêm về chủ đề này", domain: "learn.example", url: "mock://learn/topic", snippet: "Mở rộng câu hỏi bằng từ khóa cụ thể để nhận kết quả phù hợp hơn." },
    ],
  };
}

function TerminalWindow({ isMaximized, onMinimize, onToggleMaximize, onClose, entries, setEntries }: { isMaximized: boolean; onMinimize: () => void; onToggleMaximize: () => void; onClose: () => void; entries: ExplorerEntry[]; setEntries: Dispatch<SetStateAction<ExplorerEntry[]>> }) {
  const [command, setCommand] = useState("");
  const [lines, setLines] = useState<string[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [currentDirectory, setCurrentDirectory] = useState("/home/ubuntu");
  const [virtualFiles, setVirtualFiles] = useState(["Desktop", "Downloads", "sanddesk", "workspace"]);
  const supportedCommands = ["cat", "cd", "clear", "cowsay", "date", "echo", "env", "fortune", "help", "history", "hostname", "ls", "matrix", "mkdir", "neofetch", "open", "ping", "pwd", "rm", "status", "tailscale", "touch", "tree", "uname", "uptime", "whoami"];

  const executeCommand = (value: string) => {
    if (!value) return;
    if (value === "clear") { setLines([]); setCommand(""); return; }
    const [name, ...args] = value.split(" ");
    let response = "";
    if (name === "pwd") response = currentDirectory;
    else if (name === "ls") response = virtualFiles.join("  ");
    else if (name === "tree") response = `.${"\n"}├── Desktop${"\n"}├── Downloads${"\n"}├── sanddesk${"\n"}└── workspace`;
    else if (name === "help") response = "Custom commands:\n  cat cd clear cowsay date echo env fortune help history hostname ls matrix mkdir neofetch open ping pwd rm status tailscale touch tree uname uptime whoami";
    else if (name === "whoami") response = "opeclax";
    else if (name === "hostname") response = "openclaw-sandbox";
    else if (name === "uname") response = "OpenClaw Sandbox 1.0.0 linux-aarch64";
    else if (name === "date") response = new Intl.DateTimeFormat("vi-VN", { dateStyle: "full", timeStyle: "medium" }).format(new Date());
    else if (name === "history") response = history.map((item, index) => `${String(index + 1).padStart(2, " ")}  ${item}`).join("\n");
    else if (name === "echo") response = args.join(" ");
    else if (name === "env") response = "USER=opeclax\nSHELL=/bin/bash\nSANDBOX=openclaw\nNODE_ENV=development";
    else if (name === "uptime") response = "up 2 hours, 14 minutes · load average: 0.08, 0.06, 0.04";
    else if (name === "ping") response = `PING ${args[0] || "sandbox"} (127.0.0.1): 56 data bytes\n64 bytes from ${args[0] || "sandbox"}: time=0.042 ms\n--- ping statistics ---\n1 packets transmitted, 1 received, 0.0% packet loss`;
    else if (name === "status") response = "OpenClaw Sandbox · READY\nCPU  12%    RAM  384 MB\nNode c3ead6209f82 · Port 3000";
    else if (name === "tailscale") response = "Tailscale is not connected\nBackendState: NeedsLogin\nNo peers available";
    else if (name === "cat") response = args[0] === "README.md" ? "# OpenClaw Sandbox\nA tiny interactive terminal workspace." : `cat: ${args[0] || "file"}: No such file or directory`;
    else if (name === "mkdir") { const folder = args[0] || "new-folder"; setVirtualFiles((files) => [...files, folder]); response = `created directory: ${folder}`; }
    else if (name === "touch") { const file = args[0] || "new-file.txt"; setVirtualFiles((files) => [...files, file]); response = `created file: ${file}`; }
    else if (name === "rm") { const target = args[0]; setVirtualFiles((files) => files.filter((file) => file !== target)); response = target ? `removed: ${target}` : "rm: missing operand"; }
    else if (name === "cd") { const target = args[0] || "/home/ubuntu"; setCurrentDirectory(target.startsWith("/") ? target : `${currentDirectory}/${target}`); response = ""; }
    else if (name === "open") response = `opening ${args.join(" ") || "sanddesk"} in the workspace...`;
    else if (name === "cowsay") response = ` _____________\n< ${args.join(" ") || "hello sandbox"} >\n -------------\n        \\   ^__^\n         \\  (oo)\\_______\n            (__)\\       )\\/\\\n                ||----w |\n                ||     ||`;
    else if (name === "fortune") response = ["Small commands make large workflows.", "Your sandbox is ready for curious ideas.", "There is no bug in a clean terminal."][Math.floor(Math.random() * 3)];
    else if (name === "matrix") response = "01 10 11 00 101 001 110 010\n 10 01 00 11 010 111 000 101";
    else if (name === "neofetch") response = "   ____             opeclax sandbox\n  / __ \\            OS: OpenClaw Linux\n | |  | |           Shell: bash\n | |__| |           Node: c3ead6209f82\n  \\____/            Status: ready";
    else response = `bash: ${name}: command not found`;
    setLines((previous) => [...previous, `[opeclax] sandbox $ ${value}`, response]);
    setCommand("");
    setHistoryIndex(-1);
  };

  const runCommand = (event: FormEvent) => {
    event.preventDefault();
    const value = command.trim();
    if (!value) return;
    setHistory((previous) => [...previous, value]);
    executeCommand(value);
    playUiSound("action");
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.ctrlKey && event.key.toLowerCase() === "l") { event.preventDefault(); setLines([]); return; }
    if (event.key === "Tab") {
      event.preventDefault();
      const match = supportedCommands.find((item) => item.startsWith(command));
      if (match) setCommand(match);
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!history.length) return;
      const nextIndex = historyIndex < 0 ? history.length - 1 : Math.max(0, historyIndex - 1);
      setHistoryIndex(nextIndex); setCommand(history[nextIndex]);
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (historyIndex < 0) return;
      const nextIndex = historyIndex + 1;
      if (nextIndex >= history.length) { setHistoryIndex(-1); setCommand(""); }
      else { setHistoryIndex(nextIndex); setCommand(history[nextIndex]); }
    }
  };
  return <section className={`terminal-window${isMaximized ? " maximized" : ""}`}>
    <header className="terminal-header" onDoubleClick={onToggleMaximize}>
      <span className="terminal-header-icon"><TerminalIcon size={18} /></span><strong>Terminal</strong><span className="terminal-window-actions"><button aria-label="Thu nhỏ" onClick={onMinimize}><Minimize2 size={20} /></button><button aria-label={isMaximized ? "Khôi phục" : "Phóng to"} onClick={onToggleMaximize}><Maximize2 size={19} /></button><button aria-label="Đóng terminal" onClick={onClose}><X size={25} /></button></span>
    </header>
    <div className="terminal-body"><XTermSurface entries={entries} setEntries={setEntries} /></div>
  </section>;
}

function AppDialog({ app, onClose }: { app: DesktopApp; onClose: () => void }) {
  const Icon = app.icon;
  return <div className="dialog-backdrop" onClick={onClose}><section className="app-dialog" onClick={(event) => event.stopPropagation()}><button className="dialog-close" onClick={onClose} aria-label="Đóng"><X size={18} /></button><span className="dialog-icon"><Icon size={30} strokeWidth={1.9} /></span><p className="dialog-kicker">APPLICATION</p><h2>{app.name.replace("...", "")}</h2><p className="dialog-description">Đây là ứng dụng mô phỏng trong Sanddesk OS.</p><button className="dialog-action" onClick={onClose}>Mở desktop</button></section></div>;
}

function GoogleAssistantWindow({ onClose }: { onClose: () => void }) {
  const [question, setQuestion] = useState("");
  const [submittedQuestion, setSubmittedQuestion] = useState("");
  const [response, setResponse] = useState<GoogleMockResponse | null>(null);
  const [searchHistory, setSearchHistory] = useState<GoogleSearchHistoryItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [reading, setReading] = useState(false);
  const [deviceLabel, setDeviceLabel] = useState("Desktop");
  const [historyNotice, setHistoryNotice] = useState("");
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const savedHistory = window.localStorage.getItem(GOOGLE_HISTORY_KEY);
      if (savedHistory) {
        const parsed = JSON.parse(savedHistory) as unknown;
        if (Array.isArray(parsed)) setSearchHistory(parsed.filter((item): item is GoogleSearchHistoryItem => Boolean(item && typeof item === "object" && "query" in item && typeof item.query === "string" && item.query.trim())));
      }
    } catch {
      setSearchHistory([]);
    }
    const updateDeviceLabel = () => {
      const width = window.innerWidth;
      setDeviceLabel(width < 600 ? "Điện thoại" : width < 1024 ? "Tablet" : "Desktop");
    };
    updateDeviceLabel();
    window.addEventListener("resize", updateDeviceLabel);
    return () => window.removeEventListener("resize", updateDeviceLabel);
  }, []);

  const persistHistory = (nextHistory: GoogleSearchHistoryItem[]) => {
    setSearchHistory(nextHistory);
    try { window.localStorage.setItem(GOOGLE_HISTORY_KEY, JSON.stringify(nextHistory)); } catch { /* localStorage có thể bị chặn ở chế độ riêng tư */ }
  };

  const exportHistory = () => {
    const payload = { app: "Sanddesk Google Assistant", version: 1, exportedAt: new Date().toISOString(), searches: searchHistory };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `sanddesk-google-history-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    setHistoryNotice("Đã xuất file JSON");
    window.setTimeout(() => setHistoryNotice(""), 2600);
  };

  const importHistory = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as unknown;
        const candidate = Array.isArray(parsed) ? parsed : parsed && typeof parsed === "object" && "searches" in parsed ? parsed.searches : [];
        if (!Array.isArray(candidate)) throw new Error("invalid history");
        const imported = candidate.filter((item): item is GoogleSearchHistoryItem => Boolean(item && typeof item === "object" && "query" in item && typeof item.query === "string" && item.query.trim())).map((item) => ({ query: item.query.trim(), searchedAt: typeof item.searchedAt === "string" && !Number.isNaN(Date.parse(item.searchedAt)) ? item.searchedAt : new Date().toISOString() }));
        const unique = imported.filter((item, index, items) => items.findIndex((other) => other.query.toLowerCase() === item.query.toLowerCase()) === index).slice(0, 8);
        if (!unique.length) throw new Error("empty history");
        persistHistory(unique);
        setHistoryNotice(`Đã nhập ${unique.length} truy vấn`);
      } catch {
        setHistoryNotice("File JSON không hợp lệ");
      }
      window.setTimeout(() => setHistoryNotice(""), 2600);
    };
    reader.readAsText(file);
  };

  const search = (value = question) => {
    const cleanQuestion = value.trim();
    if (!cleanQuestion || isSearching) return;
    setQuestion(cleanQuestion);
    setSubmittedQuestion(cleanQuestion);
    setResponse(null);
    const nextHistory = [{ query: cleanQuestion, searchedAt: new Date().toISOString() }, ...searchHistory.filter((item) => item.query.toLowerCase() !== cleanQuestion.toLowerCase())].slice(0, 8);
    persistHistory(nextHistory);
    setIsSearching(true);
    window.setTimeout(() => {
      setResponse(getGoogleMockResponse(cleanQuestion));
      setIsSearching(false);
    }, 420);
    playUiSound("action");
  };

  const stopReading = () => {
    window.speechSynthesis?.cancel();
    setReading(false);
  };

  const readText = (text: string) => {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "vi-VN";
    utterance.rate = 0.96;
    utterance.onstart = () => setReading(true);
    utterance.onend = () => setReading(false);
    utterance.onerror = () => setReading(false);
    window.speechSynthesis.speak(utterance);
  };

  const quickQuestions = ["OpenClaw Sandbox là gì?", "Kiểm tra Tailscale", "Tối ưu cho điện thoại"];
  const clearHistory = () => persistHistory([]);
  return <section className="google-window" role="dialog" aria-label="Google Assistant mô phỏng">
    <header className="google-header">
      <span className="google-logo"><Search size={19} /></span>
      <span className="google-heading"><strong>Google Assistant</strong><small>Mô phỏng tìm kiếm & đọc</small></span>
      <span className="google-header-actions"><span className="mock-badge"><Sparkles size={12} /> MOCK</span><button onClick={onClose} aria-label="Đóng Google Assistant"><X size={22} /></button></span>
    </header>
    <div className="google-content">
      <div className="google-welcome"><span className="assistant-orb"><Sparkles size={24} /></span><div><p className="google-kicker">SANdesk SEARCH</p><h2>Tôi có thể giúp gì?</h2><p>Đặt câu hỏi để tìm thông tin mô phỏng, tóm tắt và đọc nội dung bằng giọng nói trên thiết bị của bạn.</p></div></div>
      <form className="google-search-form" onSubmit={(event) => { event.preventDefault(); search(); }}>
        <Search size={17} /><input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Hỏi Google mô phỏng..." aria-label="Câu hỏi tìm kiếm" /><button type="button" className="google-mic" aria-label="Nhập bằng giọng nói"><Mic size={17} /></button><button className="google-search-button" type="submit" disabled={isSearching}>{isSearching ? "Đang tìm" : "Tìm kiếm"}</button>
      </form>
      <section className="google-history" aria-label="Lịch sử tìm kiếm gần đây"><div className="history-heading"><span><span className="history-clock">↻</span>Tìm kiếm gần đây</span><span className="history-controls"><button type="button" onClick={exportHistory} disabled={!searchHistory.length}><Download size={12} />Xuất JSON</button><button type="button" onClick={() => importInputRef.current?.click()}><Upload size={12} />Nhập JSON</button><button type="button" onClick={clearHistory} disabled={!searchHistory.length}>Xóa lịch sử</button></span></div><input ref={importInputRef} className="history-file-input" type="file" accept=".json,application/json" onChange={importHistory} aria-label="Nhập file lịch sử JSON" />{searchHistory.length > 0 ? <div className="history-list">{searchHistory.slice(0, 5).map((item) => <button className="history-item" type="button" key={`${item.query}-${item.searchedAt}`} onClick={() => search(item.query)}><span className="history-query">{item.query}</span><span className="history-time">{new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" }).format(new Date(item.searchedAt))}</span></button>)}</div> : <p className="history-empty">Chưa có lịch sử. Bạn có thể nhập file JSON để khôi phục.</p>}<small className="history-note">Lưu cục bộ trên thiết bị này · Không đồng bộ lên Google{historyNotice && ` · ${historyNotice}`}</small></section>
      <div className="google-chips" aria-label="Câu hỏi gợi ý">{quickQuestions.map((item) => <button key={item} type="button" onClick={() => search(item)}>{item}</button>)}</div>
      {isSearching && <div className="google-loading"><span /><span /><span />Đang mô phỏng tìm kiếm...</div>}
      {!isSearching && response && <>
        <article className="assistant-answer"><div className="answer-topline"><span><Sparkles size={15} />Tóm tắt từ trợ lý</span><button type="button" onClick={() => reading ? stopReading() : readText(response.answer)}>{reading ? <><Square size={13} fill="currentColor" />Dừng đọc</> : <><Volume2 size={14} />Đọc to</>}</button></div><p>{response.answer}</p><small>Truy vấn: “{submittedQuestion}” · Nội dung mô phỏng</small></article>
        <section className="google-results"><div className="results-heading"><strong>Kết quả tham khảo</strong><span>{response.results.length} nguồn mô phỏng</span></div>{response.results.map((result) => <article className="google-result" key={result.url}><div className="result-domain"><span className="result-favicon"><Search size={12} /></span>{result.domain}<span>›</span></div><h3>{result.title}</h3><p>{result.snippet}</p><div className="result-actions"><button type="button" onClick={() => reading ? stopReading() : readText(`${result.title}. ${result.snippet}`)}>{reading ? <Square size={12} fill="currentColor" /> : <BookOpen size={13} />} {reading ? "Dừng" : "Đọc nguồn"}</button><span>{result.url.startsWith("mock:") ? "Mô phỏng" : "Liên kết tham khảo"}</span></div></article>)}</section>
      </>}
      {!isSearching && !response && <div className="google-empty"><BookOpen size={20} /><p>Thử một câu hỏi như “OpenClaw Sandbox là gì?” hoặc chọn gợi ý bên trên.</p></div>}
      <footer className="google-footer"><span><span className="status-dot" />Google mô phỏng · Không gọi Google thật</span><span>Tự co giãn: {deviceLabel}</span></footer>
    </div>
  </section>;
}

function FileExplorerWindow({ onClose, entries, setEntries }: { onClose: () => void; entries: ExplorerEntry[]; setEntries: Dispatch<SetStateAction<ExplorerEntry[]>> }) {
  const [currentPath, setCurrentPath] = useState("/home/ubuntu");
  const [query, setQuery] = useState("");
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const visibleEntries = entries.filter((entry) => entry.path.startsWith(`${currentPath}/`) && entry.path.slice(currentPath.length + 1).indexOf("/") === -1 && entry.name.toLowerCase().includes(query.toLowerCase()));
  const addEntry = (kind: ExplorerEntry["kind"]) => { const base = kind === "folder" ? "new-folder" : "new-file.txt"; const name = `${base}-${entries.length}`; setEntries((previous) => [...previous, { name, kind, path: `${currentPath}/${name}`, size: kind === "file" ? "0 KB" : undefined }]); };
  const goBack = () => setCurrentPath((path) => path === "/home/ubuntu" ? path : path.slice(0, path.lastIndexOf("/")) || "/home");
  const pathParts = currentPath.split("/").filter(Boolean);
  return <section className="file-window">
    <header className="file-header"><span className="file-header-icon"><Folder size={17} /></span><strong>Files</strong><span className="file-window-actions"><button onClick={onClose} aria-label="Đóng Files"><X size={22} /></button></span></header>
    <div className="file-toolbar"><button onClick={goBack} disabled={currentPath === "/home/ubuntu"} aria-label="Quay lại"><ArrowLeft size={16} /></button><div className="file-breadcrumb"><span>home</span>{pathParts.slice(1).map((part) => <span key={part}><ChevronRight size={13} />{part}</span>)}</div><label className="file-search"><Search size={14} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm file..." /></label></div>
    <div className="file-actions"><button onClick={() => addEntry("folder")}><FolderPlus size={15} />Thư mục mới</button><button onClick={() => addEntry("file")}><FilePlus size={15} />File mới</button><button disabled={!selectedName} onClick={() => { setEntries((previous) => previous.filter((entry) => entry.name !== selectedName)); setSelectedName(null); }}><Trash2 size={15} />Xóa</button></div>
    <div className="file-list"><div className="file-list-head"><span>TÊN</span><span>KÍCH THƯỚC</span></div>{visibleEntries.map((entry) => { const EntryIcon = entry.kind === "folder" ? Folder : FileText; return <button key={entry.path} className={`file-row${selectedName === entry.name ? " selected" : ""}`} onClick={() => setSelectedName(entry.name)} onDoubleClick={() => entry.kind === "folder" && setCurrentPath(entry.path)}><span className="file-name"><span className={`file-type ${entry.kind}`}><EntryIcon size={17} /></span>{entry.name}</span><span>{entry.kind === "folder" ? "—" : entry.size}</span></button>; })}{visibleEntries.length === 0 && <div className="file-empty">Không tìm thấy file trong thư mục này.</div>}</div>
    <footer className="file-footer"><span>{visibleEntries.length} mục</span><span>OpenClaw Sandbox · mock filesystem</span></footer>
  </section>;
}

export default function Home() {
  const [selected, setSelected] = useState<DesktopApp | null>(null);
  const [entries, setEntries] = useState<ExplorerEntry[]>(initialEntries);
  const [isTerminalMinimized, setIsTerminalMinimized] = useState(false);
  const [isTerminalMaximized, setIsTerminalMaximized] = useState(false);
  const isTerminalOpen = selected?.name === "Terminal";
  const isFilesOpen = selected?.name === "Files";
  const isGoogleOpen = selected?.name === "Google";
  const openTerminal = () => { setSelected(apps[0]); setIsTerminalMinimized(false); playUiSound("open"); };
  const openFiles = () => { setSelected(apps[1]); playUiSound("open"); };
  const openGoogle = () => { setSelected(apps.find((app) => app.name === "Google") ?? apps[0]); playUiSound("open"); };
  const closeWindow = () => { playUiSound("close"); setSelected(null); setIsTerminalMinimized(false); setIsTerminalMaximized(false); };
  useEffect(() => { if (!isTerminalOpen) setIsTerminalMaximized(false); }, [isTerminalOpen]);
  return <main className="desktop-shell">
    <section className="desktop-grid" aria-label="Danh sách ứng dụng">
      {apps.map((app) => { const Icon = app.icon; return <button key={app.name} className="desktop-app" onClick={() => app.name === "Terminal" ? openTerminal() : app.name === "Files" ? openFiles() : app.name === "Google" ? openGoogle() : setSelected(app)} aria-label={`Mở ${app.name}`}><span className="desktop-icon"><Icon size={36} strokeWidth={1.9} /></span><span className="desktop-label">{app.name}</span></button>; })}
    </section>
    <nav className="bottom-bar" aria-label="Thanh điều hướng">
      <button className="apps-button"><span className="apps-mark"><i /><i /><i /><i /></span><span>Apps</span></button><span className="bar-divider" /><span className="bar-spacer" />
      {(isTerminalOpen || isFilesOpen || isGoogleOpen) && <button className="active-window-tab" onClick={isTerminalOpen ? () => setIsTerminalMinimized((value) => !value) : closeWindow}><span className="mini-terminal">{isTerminalOpen ? <TerminalIcon size={16} /> : isFilesOpen ? <Folder size={16} /> : <Search size={16} />}</span><span>{isTerminalOpen ? "Terminal" : isFilesOpen ? "Files" : "Google"}</span><i /></button>}
      <span className="bar-divider" /><button className="command-button" aria-label="Command"><span>⌘</span><b /></button><button className="plus-button" aria-label="Thêm">+</button><span className="bar-divider" /><button className="bottom-icon" aria-label="Thông báo"><Bell size={28} strokeWidth={1.7} /></button><button className="bottom-icon" aria-label="Màn hình"><Monitor size={28} strokeWidth={1.7} /></button><div className="bottom-time"><strong>19:20</strong><span>6 thg 12</span></div>
    </nav>
    {isTerminalOpen && !isTerminalMinimized ? <TerminalWindow isMaximized={isTerminalMaximized} onMinimize={() => setIsTerminalMinimized(true)} onToggleMaximize={() => setIsTerminalMaximized((value) => !value)} onClose={closeWindow} entries={entries} setEntries={setEntries} /> : isFilesOpen ? <FileExplorerWindow onClose={closeWindow} entries={entries} setEntries={setEntries} /> : isGoogleOpen ? <GoogleAssistantWindow onClose={closeWindow} /> : selected ? <AppDialog app={selected} onClose={closeWindow} /> : null}
  </main>;
}
