import { useEffect, useRef, useState } from "react";
import "./DesktopToolWindow.css";
import { X, Save, Search, ExternalLink, Download, Upload, Monitor, Package, Calculator, Image as ImageIcon, Globe, Activity, Eye } from "lucide-react";

type Props = { app: string; onClose: () => void };
const STORE_KEY = "opeclax.desktop-tools.v1";
const readStore = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(STORE_KEY) || "{}"); } catch { return {}; } };
const writeStore = (key: string, value: string) => { const all = readStore(); all[key] = value; localStorage.setItem(STORE_KEY, JSON.stringify(all)); };

function CalculatorTool() {
  const [expr, setExpr] = useState("0");
  const [result, setResult] = useState("");
  const append = (v: string) => setExpr(old => old === "0" && /[0-9.]/.test(v) ? v : old + v);
  const calculate = () => {
    try {
      const s = expr.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-");
      if (!/^[0-9+*/().% -]+$/.test(s)) throw new Error();
      const tokens = s.match(/\d+(?:\.\d+)?|[()+*/%\-]/g) || [];
      let i = 0;
      const factor = (): number => { const t=tokens[i++]; if(t==="("){const v=sum(); if(tokens[i++]!==")") throw new Error(); return v;} if(t==="-") return -factor(); const n=Number(t); if(!Number.isFinite(n)) throw new Error(); return n; };
      const term = (): number => { let v=factor(); while(["*","/","%"].includes(tokens[i])) {const op=tokens[i++]; const n=factor(); v=op==="*"?v*n:op==="/"?v/n:v%n;} return v; };
      const sum = (): number => { let v=term(); while(tokens[i]==="+"||tokens[i]==="-"){const op=tokens[i++];const n=term();v=op==="+"?v+n:v-n;} return v; };
      const value=sum(); if(i!==tokens.length || !Number.isFinite(value)) throw new Error(); setResult(String(Number(value.toPrecision(12))));
    } catch { setResult("Biểu thức không hợp lệ"); }
  };
  return <div className="tool-calculator"><div className="calc-screen"><small>{result ? "KẾT QUẢ" : "MÁY TÍNH"}</small><strong>{result || expr}</strong></div><div className="calc-grid">{["C","(",")","÷","7","8","9","×","4","5","6","−","1","2","3","+","0",".","%","="].map(k=><button key={k} className={k==="="? "primary":""} onClick={()=>{if(k==="C"){setExpr("0");setResult("");}else if(k==="=")calculate();else{setResult("");append(k);}}}>{k}</button>)}</div></div>;
}

function TextTool({ app }: { app: string }) {
  const key = app === "Code" ? "code" : app === "Docume..." ? "documents" : "text";
  const initial = app === "Code" ? "// OPECLAX Sandbox\n// Start writing your code here.\n\nfunction main() {\n  console.log('Hello, Sandbox!');\n}\n\nmain();\n" : "";
  const [value,setValue]=useState(()=>readStore()[key] ?? initial);
  const [saved,setSaved]=useState(false);
  const [filename,setFilename]=useState(app==="Code"?"main.js":app==="Docume..."?"Untitled.md":"notes.txt");
  const save=()=>{writeStore(key,value);setSaved(true);window.setTimeout(()=>setSaved(false),1800);};
  const exportFile=()=>{const blob=new Blob([value],{type:"text/plain;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url);};
  return <div className="tool-editor"><div className="tool-toolbar"><input value={filename} onChange={e=>setFilename(e.target.value)} aria-label="Tên tệp"/><button onClick={save}><Save size={14}/>{saved?"Đã lưu":"Lưu"}</button><button onClick={exportFile}><Download size={14}/>Tải xuống</button></div><textarea spellCheck={false} value={value} onChange={e=>setValue(e.target.value)} placeholder={app==="Code"?"Viết mã JavaScript/TypeScript...":"Bắt đầu nhập nội dung..."} /><div className="tool-status">{value.length} ký tự · Lưu trên thiết bị này{saved?" · Đã lưu":""}</div></div>;
}

function SettingsTool() {
 const [settings,setSettings]=useState(()=>{try{return JSON.parse(localStorage.getItem("opeclax.settings")||"{}");}catch{return {}; }});
 const toggle=(key:string)=>setSettings((old:Record<string,boolean>)=>{const next={...old,[key]:!old[key]};localStorage.setItem("opeclax.settings",JSON.stringify(next));return next;});
 return <div className="tool-settings"><p className="tool-muted">Tùy chỉnh trải nghiệm desktop Sandbox trên thiết bị hiện tại.</p>{[["sound","Âm thanh giao diện","Phát âm thanh khi mở và thao tác ứng dụng"],["notifications","Thông báo desktop","Cho phép hiển thị thông báo trong phiên"],["animations","Hiệu ứng chuyển động","Bật chuyển cảnh cửa sổ và biểu tượng"],["compact","Giao diện gọn","Giảm khoảng cách giữa các ứng dụng"]].map(([key,title,desc])=><button className="setting-row" key={key} onClick={()=>toggle(key)}><span><b>{title}</b><small>{desc}</small></span><i className={settings[key]?"on":""}/></button>)}</div>;
}

function StoreTool() {
 const catalogue=[["Code Runner","Chạy và chỉnh sửa mã trong workspace"],["Markdown Reader","Đọc tài liệu Markdown"],["Image Tools","Công cụ xem và xử lý ảnh"],["System Monitor","Theo dõi thông tin trình duyệt"]];
 const [installed,setInstalled]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem("opeclax.installed")||"[]");}catch{return [];}});
 const change=(name:string)=>setInstalled(old=>{const next=old.includes(name)?old.filter(x=>x!==name):[...old,name];localStorage.setItem("opeclax.installed",JSON.stringify(next));return next;});
 return <div className="tool-store"><p className="tool-muted">Danh mục tiện ích cục bộ · không cài phần mềm hệ điều hành.</p>{catalogue.map(([name,desc])=><article className="store-row" key={name}><span className="store-app-icon"><Package size={20}/></span><span><b>{name}</b><small>{desc}</small></span><button onClick={()=>change(name)}>{installed.includes(name)?"Đã thêm":"Thêm"}</button></article>)}</div>;
}

function BrowserTool({ app }: { app:string }) {
 const [url,setUrl]=useState(app==="Google"?"https://www.google.com/search?q=":"https://www.mozilla.org/firefox/");
 const [query,setQuery]=useState("");
 const go=(target=url)=>{let next=target.trim();if(!/^https?:\/\//i.test(next))next="https://"+next;window.open(next,"_blank","noopener,noreferrer");};
 return <div className="tool-browser"><div className="tool-toolbar"><input value={url} onChange={e=>setUrl(e.target.value)} aria-label="Địa chỉ web"/><button onClick={()=>go()}><ExternalLink size={14}/>Mở trang</button></div><form onSubmit={e=>{e.preventDefault();go(app==="Google"?"https://www.google.com/search?q="+encodeURIComponent(query):query);}}><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={app==="Google"?"Tìm kiếm trên Google...":"Nhập URL hoặc từ khóa..."}/><button type="submit">Đi</button></form><div className="browser-info"><Globe size={26}/><b>{app==="Google"?"Google Search":"Firefox · Web launcher"}</b><p>Trang web sẽ mở trong tab mới của trình duyệt. Sandbox không thu thập mật khẩu hoặc dữ liệu đăng nhập.</p><button onClick={()=>go(app==="Google"?"https://www.google.com":"https://www.mozilla.org/firefox/")}>Mở trang chủ <ExternalLink size={13}/></button></div></div>;
}

function ImageTool({ app }: { app:string }) {
 const [src,setSrc]=useState(""); const [name,setName]=useState("");
 const [filter,setFilter]=useState("none"); const ref=useRef<HTMLInputElement>(null);
 const load=(file?:File)=>{if(!file)return;setName(file.name);setSrc(URL.createObjectURL(file));};
 useEffect(()=>()=>{if(src.startsWith("blob:"))URL.revokeObjectURL(src);},[src]);
 return <div className="tool-image"><div className="tool-toolbar"><button onClick={()=>ref.current?.click()}><Upload size={14}/>Chọn ảnh</button><input ref={ref} hidden type="file" accept="image/*" onChange={e=>load(e.target.files?.[0])}/>{app==="GIMP"&&<><button onClick={()=>setFilter("grayscale(1)")}>Đen trắng</button><button onClick={()=>setFilter("contrast(1.5) saturate(1.4)")}>Tăng tương phản</button><button onClick={()=>setFilter("none")}>Đặt lại</button></>}</div>{src?<div className="image-stage"><img src={src} style={{filter}} alt={name}/><small>{name}</small></div>:<button className="image-empty" onClick={()=>ref.current?.click()}><ImageIcon size={34}/><b>{app==="GIMP"?"Mở ảnh để chỉnh sửa":"Chọn ảnh để xem"}</b><span>PNG · JPG · GIF · WebP</span></button>}</div>;
}

function MonitorTool() {
 const [now,setNow]=useState(Date.now()); useEffect(()=>{const id=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(id);},[]);
 const nav=navigator as Navigator & {deviceMemory?:number;hardwareConcurrency?:number};
 const rows=[["Trạng thái","Đang hoạt động"],["Thời gian phiên",new Date(now).toLocaleTimeString("vi-VN")],["Kích thước màn hình",window.screen.width+" × "+window.screen.height],["Viewport",window.innerWidth+" × "+window.innerHeight],["CPU logic",String(nav.hardwareConcurrency??"Không rõ")],["RAM thiết bị",nav.deviceMemory?nav.deviceMemory+" GB":"Trình duyệt không cung cấp"],["Ngôn ngữ",navigator.language],["Nền tảng",navigator.platform]];
 return <div className="tool-monitor"><div className="monitor-banner"><Activity size={20}/><span><b>Desktop session</b><small>Thông tin trình duyệt · chỉ đọc</small></span><strong>ONLINE</strong></div>{rows.map(([k,v])=><div className="monitor-row" key={k}><span>{k}</span><b>{v}</b></div>)}</div>;
}

function EyesTool() {
 const [pos,setPos]=useState({x:0,y:0});
 return <div className="tool-eyes" onMouseMove={e=>{const r=e.currentTarget.getBoundingClientRect();setPos({x:(e.clientX-r.left-r.width/2)/18,y:(e.clientY-r.top-r.height/2)/18});}} onTouchMove={e=>{const t=e.touches[0],r=e.currentTarget.getBoundingClientRect();setPos({x:(t.clientX-r.left-r.width/2)/18,y:(t.clientY-r.top-r.height/2)/18});}}><div className="eyes-pair">{[0,1].map(n=><span className="eye" key={n}><i style={{transform:"translate("+pos.x+"px,"+pos.y+"px)"}}/></span>)}</div><b>XEyes</b><small>Di chuyển chuột hoặc chạm để mắt dõi theo.</small></div>;
}

export default function DesktopToolWindow({app,onClose}:Props) {
 const title=app.replace("...","");
 return <section className="desktop-tool-window" role="dialog" aria-label={title}>
  <header className="desktop-tool-header"><span><Monitor size={16}/><b>{title}</b></span><small>OPECLAX DESKTOP</small><button onClick={onClose} aria-label="Đóng"><X size={20}/></button></header>
  <div className="desktop-tool-content">
   {app==="Calculator"?<CalculatorTool/>:
    ["Code","Docume...","Text Editor"].includes(app)?<TextTool app={app}/>:
    app==="Settings"?<SettingsTool/>:app==="App Store"?<StoreTool/>:
    ["Google","Firefox"].includes(app)?<BrowserTool app={app}/>:
    ["GIMP","Image Vi..."].includes(app)?<ImageTool app={app}/>:
    app==="System ..."?<MonitorTool/>:app==="XEyes"?<EyesTool/>:<div className="tool-muted">Ứng dụng chưa được hỗ trợ.</div>}
  </div>
 </section>;
}
