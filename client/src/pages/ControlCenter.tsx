import { useState } from "react";
import {
  Activity, ArrowUpRight, Bot, Boxes, Braces, Cloud, Code2, Command,
  Database, FileText, FolderGit2, Gauge, GitBranch, HardDrive,
  LayoutDashboard, LockKeyhole, Menu, Network, Package, Rocket,
  Server, ShieldCheck, Terminal, Workflow, X,
  type LucideIcon,
} from "lucide-react";
import "./ControlCenter.css";

type Section = "overview" | "workspaces" | "products" | "infrastructure" | "security";

const navigation: { id: Section; label: string; icon: LucideIcon }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "workspaces", label: "Workspaces", icon: Boxes },
  { id: "products", label: "Products", icon: Package },
  { id: "infrastructure", label: "Infrastructure", icon: Cloud },
  { id: "security", label: "Security & Audit", icon: ShieldCheck },
];

const workspaces = [
  { name: "AI Workspace", detail: "Agents, MCP servers, AI SDKs", icon: Bot, state: "Registry pending" },
  { name: "Code Workspace", detail: "IDE, SDK, GitHub workflows", icon: Code2, state: "Registry pending" },
  { name: "Terminal & Runtime", detail: "Shell, sandbox, PTY sessions", icon: Terminal, state: "Sandbox preview" },
  { name: "Projects & Repos", detail: "Source, ownership, branches", icon: FolderGit2, state: "Inventory pending" },
  { name: "Deployments & CI/CD", detail: "Actions, builds, releases", icon: Workflow, state: "Not connected" },
  { name: "Files & Artifacts", detail: "Documentation, packages, outputs", icon: FileText, state: "Registry pending" },
];

const products = [
  { name: "HXX / ClipViet", detail: "Video catalog, playback and APIs", icon: Activity, category: "Media platform" },
  { name: "ITermux", detail: "Native terminal for iOS and macOS", icon: Terminal, category: "Developer tools" },
  { name: "Telegram Hub", detail: "Bots, accounts and campaign services", icon: Network, category: "Messaging platform" },
  { name: "Web Platform", detail: "Homepage, websites and admin surfaces", icon: Braces, category: "Web products" },
  { name: "Documentation", detail: "Docs, API contracts and SDK references", icon: FileText, category: "Knowledge system" },
];

function StatusPill({ children }: { children: string }) {
  return <span className="cc-status"><i />{children}</span>;
}

export default function ControlCenter() {
  const [active, setActive] = useState<Section>("overview");
  const [menuOpen, setMenuOpen] = useState(false);
  const current = navigation.find((item) => item.id === active) ?? navigation[0];

  return (
    <main className="cc-shell">
      <aside className={`cc-sidebar${menuOpen ? " is-open" : ""}`}>
        <div className="cc-brand">
          <div className="cc-mark"><Command size={18} /></div>
          <div><strong>SANDBOX</strong><span>UNIFIED ECOSYSTEM</span></div>
          <button className="cc-close-menu" onClick={() => setMenuOpen(false)} aria-label="Close menu"><X size={18} /></button>
        </div>
        <div className="cc-org-label">CONTROL CENTER</div>
        <nav className="cc-nav" aria-label="Main navigation">
          {navigation.map((item) => {
            const Icon = item.icon;
            return <button key={item.id} className={active === item.id ? "active" : ""} onClick={() => { setActive(item.id); setMenuOpen(false); }}>
              <Icon size={17} /><span>{item.label}</span>{active === item.id && <span className="cc-nav-indicator" />}
            </button>;
          })}
        </nav>
        <div className="cc-sidebar-bottom">
          <div className="cc-connection"><span className="cc-dot" /><div><strong>GitHub workspace</strong><small>opeclax-sandbox</small></div></div>
          <a href="https://github.com/opeclax-sandbox" target="_blank" rel="noreferrer">Open organization <ArrowUpRight size={14} /></a>
        </div>
      </aside>

      {menuOpen && <button className="cc-scrim" onClick={() => setMenuOpen(false)} aria-label="Close navigation" />}

      <section className="cc-main">
        <header className="cc-topbar">
          <button className="cc-menu-button" onClick={() => setMenuOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
          <div className="cc-breadcrumb"><span>SANDBOX</span><b>/</b>{current.label}</div>
          <div className="cc-top-actions"><span className="cc-env"><i />CONTROL PLANE</span><span className="cc-avatar">OS</span></div>
        </header>

        <div className="cc-content">
          <div className="cc-page-heading">
            <div><div className="cc-eyebrow">OPECLAX SANDBOX / ECOSYSTEM</div><h1>{active === "overview" ? "Control Center" : current.label}</h1>
              <p>Quản lý dự án, repository và hạ tầng trong một hệ sinh thái thống nhất.</p></div>
            <a className="cc-github-link" href="https://github.com/opeclax-sandbox" target="_blank" rel="noreferrer"><GitBranch size={15} /> GitHub organization <ArrowUpRight size={14} /></a>
          </div>

          {active === "overview" && <>
            <section className="cc-metrics">
              <article><span>WORKSPACES</span><strong>06</strong><small>Core control modules</small></article>
              <article><span>PRODUCT SYSTEMS</span><strong>05</strong><small>Independent product areas</small></article>
              <article><span>INTEGRATIONS</span><strong>—</strong><small>Awaiting verified connections</small></article>
              <article><span>DEPLOYMENTS</span><strong>—</strong><small>No live status asserted</small></article>
            </section>
            <section className="cc-section">
              <div className="cc-section-heading"><div><span className="cc-eyebrow">CONTROL PLANE</span><h2>Core workspaces</h2></div><button onClick={() => setActive("workspaces")}>View all <ArrowUpRight size={14} /></button></div>
              <div className="cc-card-grid">
                {workspaces.map((item) => { const Icon = item.icon; return <article className="cc-module-card" key={item.name}>
                  <div className="cc-card-top"><span className="cc-icon-box"><Icon size={18} /></span><StatusPill>{item.state}</StatusPill></div>
                  <h3>{item.name}</h3><p>{item.detail}</p><div className="cc-card-footer"><span>MODULE</span><ArrowUpRight size={15} /></div>
                </article>; })}
              </div>
            </section>
            <section className="cc-section">
              <div className="cc-section-heading"><div><span className="cc-eyebrow">PRODUCT LAYER</span><h2>Independent systems</h2></div><button onClick={() => setActive("products")}>View products <ArrowUpRight size={14} /></button></div>
              <div className="cc-product-list">
                {products.map((item) => { const Icon = item.icon; return <article key={item.name}><span className="cc-product-icon"><Icon size={17} /></span><div><strong>{item.name}</strong><small>{item.detail}</small></div><span className="cc-product-category">{item.category}</span><ArrowUpRight size={15} /></article>; })}
              </div>
            </section>
          </>}

          {active === "workspaces" && <section className="cc-section"><div className="cc-section-heading"><div><span className="cc-eyebrow">WORKSPACE REGISTRY</span><h2>Control modules</h2></div></div><div className="cc-card-grid">{workspaces.map((item) => { const Icon = item.icon; return <article className="cc-module-card" key={item.name}><div className="cc-card-top"><span className="cc-icon-box"><Icon size={18} /></span><StatusPill>{item.state}</StatusPill></div><h3>{item.name}</h3><p>{item.detail}</p><div className="cc-card-footer"><span>CONNECTION NOT VERIFIED</span><ArrowUpRight size={15} /></div></article>; })}</div></section>}

          {active === "products" && <section className="cc-section"><div className="cc-section-heading"><div><span className="cc-eyebrow">PRODUCT REGISTRY</span><h2>Independent product systems</h2></div></div><div className="cc-product-list">{products.map((item) => { const Icon = item.icon; return <article key={item.name}><span className="cc-product-icon"><Icon size={17} /></span><div><strong>{item.name}</strong><small>{item.detail}</small></div><span className="cc-product-category">{item.category}</span><ArrowUpRight size={15} /></article>; })}</div><p className="cc-note">Các hệ thống được liệt kê theo kiến trúc mục tiêu. Repository mapping và trạng thái vận hành sẽ chỉ được đánh dấu sau khi xác minh.</p></section>}

          {active === "infrastructure" && <section className="cc-section"><div className="cc-section-heading"><div><span className="cc-eyebrow">SERVICE PROVIDERS</span><h2>Infrastructure registry</h2></div></div><div className="cc-infra-grid">{[{name:"Cloudflare",desc:"DNS, Workers, R2, Queues",icon:Cloud},{name:"Vercel",desc:"Web hosting and deployments",icon:Rocket},{name:"Neon / Database",desc:"Managed database services",icon:Database},{name:"Runtime / Sandbox",desc:"PTY, processes and isolated execution",icon:Server}].map((item) => { const Icon=item.icon; return <article key={item.name}><Icon size={19}/><strong>{item.name}</strong><span>{item.desc}</span><StatusPill>Not connected</StatusPill></article>; })}</div><p className="cc-note">Chưa có provider nào được xác nhận kết nối trong Control Center.</p></section>}

          {active === "security" && <section className="cc-section"><div className="cc-section-heading"><div><span className="cc-eyebrow">GOVERNANCE</span><h2>Security & audit</h2></div></div><div className="cc-security-panel"><LockKeyhole size={22}/><div><strong>Audit pipeline not configured</strong><p>Access policies, secret references, activity logs and deployment approvals sẽ được tích hợp sau khi xác minh từng provider.</p></div></div><div className="cc-security-grid"><article><ShieldCheck size={18}/><strong>Access control</strong><span>Pending setup</span></article><article><HardDrive size={18}/><strong>Secret management</strong><span>External provider required</span></article><article><Gauge size={18}/><strong>Runtime policies</strong><span>Pending review</span></article><article><Package size={18}/><strong>Artifact integrity</strong><span>Pending setup</span></article></div></section>}

          <footer className="cc-footer"><span>SANDBOX CONTROL CENTER</span><span>Foundation UI · integrations pending verification</span></footer>
        </div>
      </section>
    </main>
  );
}
