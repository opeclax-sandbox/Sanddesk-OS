import { useState } from "react";
import {
  ArrowLeft, ArrowUpRight, Bot, Boxes, Cloud, Code2, Command, ExternalLink,
  Database, FileText, FolderGit2, Gauge, GitBranch, HardDrive,
  LayoutDashboard, LockKeyhole, Menu, Package, Rocket,
  Server, ShieldCheck, Terminal, Workflow, X,
  type LucideIcon,
} from "lucide-react";
import "./ControlCenter.css";
import { independentProjects } from "../data/projectRegistry";

type Section = "overview" | "workspaces" | "projects" | "infrastructure" | "security";

const navigation: { id: Section; label: string; icon: LucideIcon }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "workspaces", label: "All groups", icon: Boxes },
  { id: "projects", label: "Projects & Repos", icon: FolderGit2 },
  { id: "infrastructure", label: "Infrastructure", icon: Cloud },
  { id: "security", label: "Security & Audit", icon: ShieldCheck },
];

const workspaces = [
  { name: "AI Workspace", detail: "AI agents, MCP servers, model connections and SDKs", icon: Bot, state: "Registry pending", scope: ["AI Agent Runtime", "MCP tools and integrations", "Model and SDK configuration"], route: undefined },
  { name: "Code Workspace", detail: "AI Code Editor, GitHub Explorer and reviewed patches", icon: Code2, state: "IDE route available", scope: ["Code Editor and project files", "AI Agent + Copilot modes", "GitHub branch and pull request workflow"], route: "/ide" },
  { name: "Terminal & Runtime", detail: "Sandbox sessions, shell, processes and runtime status", icon: Terminal, state: "Sandbox route available", scope: ["Runtime and session status", "Terminal and process controls", "Execution must be verified before being marked live"], route: "/cloud" },
  { name: "Projects & Repos", detail: "Repositories, branches, ownership and source inventory", icon: FolderGit2, state: "Inventory pending", scope: ["Connected GitHub repositories", "Branches and pull requests", "Project ownership and source mapping"], route: undefined },
  { name: "Deployments & CI/CD", detail: "Builds, checks, Preview deployments and releases", icon: Workflow, state: "Not connected", scope: ["GitHub Actions and CI checks", "Vercel Preview deployment status", "Release history and approval gates"], route: undefined },
  { name: "Files & Artifacts", detail: "Documentation, generated files, packages and outputs", icon: FileText, state: "Registry pending", scope: ["Project documentation", "Build artifacts and generated files", "SDK and package outputs"], route: undefined },
];

function StatusPill({ children }: { children: string }) {
  return <span className="cc-status"><i />{children}</span>;
}

export default function ControlCenter() {
  const [active, setActive] = useState<Section>("overview");
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedWorkspace, setSelectedWorkspace] = useState<string | null>(null);
  const current = navigation.find((item) => item.id === active) ?? navigation[0];
  const selected = workspaces.find((item) => item.name === selectedWorkspace);

  const openWorkspace = (name: string) => {
    setSelectedWorkspace(name);
    setActive("workspaces");
    setMenuOpen(false);
  };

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
            return <button key={item.id} className={active === item.id ? "active" : ""} onClick={() => { setActive(item.id); setSelectedWorkspace(null); setMenuOpen(false); }}>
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
          <button className="cc-menu-button" onClick={() => setMenuOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
          <div className="cc-breadcrumb"><span>SANDBOX</span><b>/</b>{selected ? selected.name : current.label}</div>
          <div className="cc-top-actions"><span className="cc-env"><i />CONTROL PLANE</span><span className="cc-avatar">OS</span></div>
        </header>

        <div className="cc-content">
          {selected ? (
            <>
              <button className="cc-back-button" onClick={() => setSelectedWorkspace(null)}><ArrowLeft size={15} /> Back to all groups</button>
              <div className="cc-page-heading">
                <div><div className="cc-eyebrow">SANDBOX / WORKSPACE DETAIL</div><h1>{selected.name}</h1><p>{selected.detail}</p></div>
                <StatusPill>{selected.state}</StatusPill>
              </div>
              <section className="cc-section">
                <div className="cc-section-heading"><div><span className="cc-eyebrow">GROUP CONTENTS</span><h2>Included areas</h2></div></div>
                <div className="cc-detail-list">
                  {selected.scope.map((item) => <article key={item}><span className="cc-detail-check" /><span>{item}</span></article>)}
                </div>
              </section>
              <section className="cc-section">
                <div className="cc-section-heading"><div><span className="cc-eyebrow">ACCESS</span><h2>Workspace entry</h2></div></div>
                {selected.route ? <a className="cc-open-workspace" href={selected.route}>Open {selected.name}<ArrowUpRight size={16} /></a> : <div className="cc-security-panel"><LockKeyhole size={20} /><div><strong>Workspace route is not connected yet</strong><p>This group is visible in the Control Center, but its dedicated page or provider connection has not been verified. No working URL is being fabricated.</p></div></div>}
              </section>
            </>
          ) : (
            <>
              <div className="cc-page-heading">
                <div><div className="cc-eyebrow">OPECLAX SANDBOX / ECOSYSTEM</div><h1>{active === "overview" ? "Sandbox Control Center" : current.label}</h1><p>Một dashboard quản trị tổng quan cho tất cả nhóm, workspace và hệ thống Sandbox.</p></div>
                <a className="cc-github-link" href="https://github.com/opeclax-sandbox" target="_blank" rel="noreferrer"><GitBranch size={15} /> GitHub organization <ArrowUpRight size={14} /></a>
              </div>

              {active === "overview" && <>
                <section className="cc-metrics">
                  <article><span>WORKSPACE GROUPS</span><strong>06</strong><small>All groups in one control plane</small></article>
                  <article><span>INDEPENDENT WEBSITES</span><strong>11</strong><small>Separate repositories and deployments</small></article>
                  <article><span>INTEGRATIONS</span><strong>—</strong><small>Awaiting verified connections</small></article>
                  <article><span>DEPLOYMENTS</span><strong>—</strong><small>Live status not yet verified</small></article>
                </section>
                <section className="cc-section">
                  <div className="cc-section-heading"><div><span className="cc-eyebrow">SANDBOX CONTROL PLANE</span><h2>All workspace groups</h2></div><button onClick={() => setActive("workspaces")}>View all <ArrowUpRight size={14} /></button></div>
                  <div className="cc-card-grid">
                    {workspaces.map((item) => { const Icon = item.icon; return <button type="button" className="cc-module-card cc-module-button" key={item.name} onClick={() => openWorkspace(item.name)} aria-label={`Open ${item.name}`}>
                      <div className="cc-card-top"><span className="cc-icon-box"><Icon size={18} /></span><StatusPill>{item.state}</StatusPill></div>
                      <h3>{item.name}</h3><p>{item.detail}</p><div className="cc-card-footer"><span>OPEN GROUP</span><ArrowUpRight size={15} /></div>
                    </button>; })}
                  </div>
                </section>
                <section className="cc-section">
                  <div className="cc-section-heading"><div><span className="cc-eyebrow">INDEPENDENT PROJECT REGISTRY</span><h2>11 separate websites</h2></div><button onClick={() => setActive("projects")}>View registry <ArrowUpRight size={14} /></button></div>
                  <div className="cc-project-list">
                    {independentProjects.slice(0, 4).map((project) => <article key={project.id}>
                      <span className="cc-project-icon"><FolderGit2 size={16} /></span>
                      <div><strong>{project.repository}</strong><small>{project.owner} · {project.category}</small></div>
                      <span className="cc-project-state">Repo registered</span>
                      <a href={project.repoUrl} target="_blank" rel="noreferrer" aria-label={`Open ${project.owner}/${project.repository} on GitHub`}><ExternalLink size={15} /></a>
                    </article>)}
                  </div>
                </section>
              </>}

              {active === "workspaces" && <section className="cc-section"><div className="cc-section-heading"><div><span className="cc-eyebrow">WORKSPACE REGISTRY</span><h2>All groups</h2></div></div><div className="cc-card-grid">{workspaces.map((item) => { const Icon = item.icon; return <button type="button" className="cc-module-card cc-module-button" key={item.name} onClick={() => openWorkspace(item.name)}><div className="cc-card-top"><span className="cc-icon-box"><Icon size={18} /></span><StatusPill>{item.state}</StatusPill></div><h3>{item.name}</h3><p>{item.detail}</p><div className="cc-card-footer"><span>OPEN GROUP</span><ArrowUpRight size={15} /></div></button>; })}</div></section>}

              {active === "projects" && <section className="cc-section">
                <div className="cc-section-heading"><div><span className="cc-eyebrow">PROJECT / REPOSITORY REGISTRY</span><h2>11 independent websites</h2></div></div>
                <p className="cc-note">Mỗi repository là một dự án và website riêng. Control Center chỉ lập danh mục và điều phối; không hợp nhất mã nguồn, database, cấu hình hoặc deployment. Trạng thái website/runtime chưa được xác minh tại đây.</p>
                <div className="cc-project-list">
                  {independentProjects.map((project) => <article key={project.id}>
                    <span className="cc-project-icon"><FolderGit2 size={16} /></span>
                    <div><strong>{project.repository}</strong><small>{project.owner} · {project.category} · {project.description}</small></div>
                    <span className="cc-project-state">Repo registered</span>
                    <a href={project.repoUrl} target="_blank" rel="noreferrer" aria-label={`Open ${project.owner}/${project.repository} on GitHub`}><ExternalLink size={15} /></a>
                  </article>)}
                </div>
                <p className="cc-note">GitHub repository links are registered. Website URLs, branch health, CI and deployment state remain unverified until each provider is connected and checked.</p>
              </section>}

              {active === "infrastructure" && <section className="cc-section"><div className="cc-section-heading"><div><span className="cc-eyebrow">SERVICE PROVIDERS</span><h2>Infrastructure registry</h2></div></div><div className="cc-infra-grid">{[{name:"Cloudflare",desc:"DNS, Workers, R2, Queues",icon:Cloud},{name:"Vercel",desc:"Web hosting and deployments",icon:Rocket},{name:"Neon / Database",desc:"Managed database services",icon:Database},{name:"Runtime / Sandbox",desc:"PTY, processes and isolated execution",icon:Server}].map((item) => { const Icon=item.icon; return <article key={item.name}><Icon size={19}/><strong>{item.name}</strong><span>{item.desc}</span><StatusPill>Not connected</StatusPill></article>; })}</div><p className="cc-note">No provider connection is asserted until verified.</p></section>}

              {active === "security" && <section className="cc-section"><div className="cc-section-heading"><div><span className="cc-eyebrow">GOVERNANCE</span><h2>Security & audit</h2></div></div><div className="cc-security-panel"><LockKeyhole size={22}/><div><strong>Audit pipeline not configured</strong><p>Access policies, secret references, activity logs and deployment approvals are pending provider verification.</p></div></div><div className="cc-security-grid"><article><ShieldCheck size={18}/><strong>Access control</strong><span>Pending setup</span></article><article><HardDrive size={18}/><strong>Secret management</strong><span>External provider required</span></article><article><Gauge size={18}/><strong>Runtime policies</strong><span>Pending review</span></article><article><Package size={18}/><strong>Artifact integrity</strong><span>Pending setup</span></article></div></section>}
            </>
          )}
          <footer className="cc-footer"><span>SANDBOX CONTROL CENTER</span><span>Unified overview · integrations pending verification</span></footer>
        </div>
      </section>
    </main>
  );
}
