import { useEffect, useState } from "react";
import {
  AlertTriangle, ArrowLeft, ArrowUpRight, Bot, Boxes, CheckCircle2, Clock3, Cloud, Code2, Command, ExternalLink, ClipboardCheck,
  Database, FileText, FolderGit2, Gauge, GitBranch, GitCommit, GitPullRequest, HardDrive,
  LayoutDashboard, LockKeyhole, Menu, Package, RefreshCw, Rocket,
  Server, ShieldCheck, Terminal, Workflow, X,
  type LucideIcon,
} from "lucide-react";
import "./ControlCenter.css";
import { independentProjects } from "../data/projectRegistry";
import type { ProjectSnapshot } from "@shared/githubCoordinator";
import { trpc } from "../lib/trpc";
import ApprovalCenter from "./ApprovalCenter";

type Section = "overview" | "workspaces" | "projects" | "approvals" | "infrastructure" | "security";

const navigation: { id: Section; label: string; icon: LucideIcon }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "workspaces", label: "All groups", icon: Boxes },
  { id: "projects", label: "Projects & Repos", icon: FolderGit2 },
  { id: "approvals", label: "Approval Center", icon: ClipboardCheck },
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
  { name: "Cloud Storage", detail: "OCODEJS media storage backed by Cloudflare Workers, R2 and D1", icon: HardDrive, state: "External service verified", scope: ["Storage endpoint: storage.ocodejs.studio", "Storage CI endpoint: storage-ci.ocodejs.studio (secret-protected)", "Cloudflare Worker: ocodejs-cloud-storage", "R2 bucket: ocodejs-cloud-storage", "D1 metadata and quota registry", "HC.Clip / Telegram media ingestion", "Read-only Control Center links; no storage mutations or secret exposure"], route: "https://storage.ocodejs.studio" },
];

function ProjectCoordinator() {
  const [snapshots, setSnapshots] = useState<ProjectSnapshot[]>([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [lastChecked, setLastChecked] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const snapshotsQuery = trpc.githubCoordinator.snapshotAll.useQuery(undefined, { enabled: false, retry: false });
  const approvalAccess = trpc.approvalCenter.access.useQuery(undefined, { retry: false });
  const approvalRows = trpc.approvalCenter.list.useQuery(undefined, { retry: false, refetchOnWindowFocus: false });
  const approvalUtils = trpc.useUtils();
  const [queueFeedback, setQueueFeedback] = useState<string | null>(null);
  const queuePullRequest = trpc.approvalCenter.create.useMutation({
    onSuccess: async () => { setQueueFeedback("Pull request added to the team approval queue."); await approvalUtils.approvalCenter.list.invalidate(); },
    onError: error => setQueueFeedback(error.message),
  });

  const scan = async () => {
    if (loading) return;
    setLoading(true);
    setProgress(0);
    setScanError(null);
    try {
      const result = await snapshotsQuery.refetch();
      if (result.error) {
        setScanError(result.error.message);
        return;
      }
      const rows = result.data ?? [];
      setSnapshots(rows);
      setProgress(rows.length);
      setLastChecked(new Date().toISOString());
    } catch (error) {
      setScanError(error instanceof Error ? error.message : "GitHub read failed.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void scan(); }, []);

  const readyCount = snapshots.filter((item) => item.errors.length === 0).length;
  const issueCount = snapshots.filter((item) => item.errors.length > 0).length;
  const openPulls = snapshots.reduce((sum, item) => sum + item.pullRequests.filter((pr) => pr.state === "open").length, 0);

  return <section className="cc-section">
    <div className="cc-coordinator-head">
      <div><span className="cc-eyebrow">READ-ONLY GITHUB API</span><h2>Repository health</h2><p>Đọc metadata, branches, commit gần nhất, pull requests và GitHub Actions. Không ghi dữ liệu vào repository.</p></div>
      <button className="cc-refresh-button" type="button" onClick={() => void scan()} disabled={loading}><RefreshCw size={14} className={loading ? "cc-spin" : ""} />{loading ? `Reading ${progress}/11` : "Refresh all"}</button>
    </div>
    <div className="cc-coordinator-summary">
      <article><span>REPOSITORIES</span><strong>{snapshots.length}/11</strong></article>
      <article><span>READABLE</span><strong>{readyCount}</strong></article>
      <article><span>NEEDS ATTENTION</span><strong>{issueCount}</strong></article>
      <article><span>OPEN PRs</span><strong>{openPulls}</strong></article>
    </div>
    {loading && <div className="cc-scan-progress"><span style={{ width: `${(progress / 11) * 100}%` }} /></div>}
    <p className="cc-note">{lastChecked ? `Last checked: ${new Date(lastChecked).toLocaleString()}` : "Waiting for the first GitHub read."} · Maximum 2 repositories are queried concurrently. No automatic polling. {snapshots.some((item) => item.rateLimitRemaining !== null) ? `API quota remaining: ${Math.min(...snapshots.map((item) => item.rateLimitRemaining).filter((value): value is number => value !== null))}` : ""}</p>
    {scanError && <p className="cc-coordinator-error"><AlertTriangle size={12} />{scanError}</p>}
    {queueFeedback && <p className="cc-note" role="status">{queueFeedback}</p>}
    <div className="cc-coordinator-list">
      {independentProjects.map((project) => {
        const snapshot = snapshots.find((item) => item.projectId === project.id);
        const openCount = snapshot?.pullRequests.filter((item) => item.state === "open").length ?? 0;
        const latestRun = snapshot?.workflowRuns[0];
        const latestRunState = latestRun ? latestRun.status === "completed" ? latestRun.conclusion ?? "completed" : latestRun.status : "not available";
        const hasErrors = Boolean(snapshot?.errors.length);
        const fullyRead = Boolean(snapshot && !hasErrors);
        return <article className="cc-coordinator-card" key={project.id}>
          <div className="cc-coordinator-card-head">
            <span className="cc-project-icon"><FolderGit2 size={16} /></span>
            <div><strong>{project.owner}/{project.repository}</strong><small>{project.category} · {snapshot?.visibility ?? "Visibility pending"}{snapshot?.archived ? " · Archived" : ""}</small></div>
            <span className={fullyRead ? "cc-read-state is-ok" : hasErrors ? "cc-read-state is-warning" : "cc-read-state"}>{fullyRead ? <CheckCircle2 size={12} /> : hasErrors ? <AlertTriangle size={12} /> : <Clock3 size={12} />}{fullyRead ? "Read OK" : hasErrors ? "Partial / error" : "Pending"}</span>
          </div>
          <div className="cc-coordinator-facts">
            <div><span>DEFAULT BRANCH</span><strong>{snapshot?.defaultBranch ?? "—"}</strong></div>
            <div><span>BRANCHES</span><strong>{snapshot ? snapshot.branches.length : "—"}</strong></div>
            <div><span>OPEN PRs</span><strong>{snapshot ? openCount : "—"}</strong></div>
            <div><span>LATEST CI</span><strong className={latestRun?.conclusion === "success" ? "cc-ci-success" : latestRun?.conclusion === "failure" ? "cc-ci-failure" : ""}>{latestRunState}</strong></div>
          </div>
          <div className="cc-coordinator-commit">
            <GitCommit size={14} />
            {snapshot?.latestCommit ? <a href={snapshot.latestCommit.url} target="_blank" rel="noreferrer"><code>{snapshot.latestCommit.shortSha}</code> {snapshot.latestCommit.message}</a> : <span>{snapshot ? "Latest commit unavailable" : "Commit not read yet"}</span>}
          </div>
          {snapshot && <div className="cc-coordinator-details">
            <details><summary><GitBranch size={13} /> Branches ({snapshot.branches.length})</summary>
              {snapshot.branches.length ? snapshot.branches.map((item) => <div className="cc-detail-row" key={item.name}><span>{item.name}{item.protected ? " · protected" : ""}</span><code>{item.sha.slice(0, 7)}</code></div>) : <p className="cc-note">No branch data returned.</p>}
            </details>
            <details><summary><GitPullRequest size={13} /> Pull requests ({snapshot.pullRequests.length})</summary>
              {snapshot.pullRequests.length ? snapshot.pullRequests.slice(0, 8).map((item) => {
                const requestTitle = "Review " + project.owner + "/" + project.repository + "#" + item.number + ": " + item.title;
                const alreadyQueued = (approvalRows.data ?? []).some((request) => request.title === requestTitle && request.status === "pending");
                return <div className="cc-detail-row cc-pr-detail-row" key={item.number}><a href={item.url} target="_blank" rel="noreferrer"><span>#{item.number} {item.title}{item.draft ? " · Draft" : ""}</span><code>{item.state}</code></a>{item.state === "open" && (approvalAccess.data?.role === "owner" || approvalAccess.data?.role === "approver") && <button type="button" className="cc-pr-queue-button" disabled={alreadyQueued || queuePullRequest.isPending} onClick={() => queuePullRequest.mutate({ title: requestTitle, summary: "Team review requested for " + project.owner + "/" + project.repository + " pull request #" + item.number + ".\n\nHead: " + item.head + "\nBase: " + item.base + "\nDraft: " + (item.draft ? "yes" : "no") + "\n\nReview the GitHub pull request and record the team decision here. Approval does not merge the pull request or execute any external action.", kind: "code", projectId: project.id, repository: project.owner + "/" + project.repository, environment: "other", targetUrl: item.url, payload: { source: "github_pull_request", number: item.number, head: item.head, base: item.base, draft: item.draft, url: item.url } })}>{alreadyQueued ? "Queued" : "Request approval"}</button>}</div>;
              }) : <p className="cc-note">No pull requests returned.</p>}
            </details>
            <details><summary><Workflow size={13} /> GitHub Actions ({snapshot.workflowRuns.length})</summary>
              {snapshot.workflowRuns.length ? snapshot.workflowRuns.slice(0, 5).map((item) => <a className="cc-detail-row" href={item.url} target="_blank" rel="noreferrer" key={item.id}><span>{item.name} · {item.branch}</span><code>{item.conclusion ?? item.status}</code></a>) : <p className="cc-note">No workflow runs returned. Actions may be disabled or unavailable.</p>}
            </details>
          </div>}
          {snapshot?.errors.map((error) => <p className="cc-coordinator-error" key={error}><AlertTriangle size={12} />{error}</p>)}
          <div className="cc-coordinator-foot"><a href={project.repoUrl} target="_blank" rel="noreferrer">Open repository <ExternalLink size={12} /></a>{snapshot && <span>Checked {new Date(snapshot.checkedAt).toLocaleTimeString()}</span>}</div>
        </article>;
      })}
    </div>
    <p className="cc-note">GitHub is queried server-side through the authenticated admin-only tRPC endpoint. The token is never sent to the browser. Private repositories require read access; missing repository/Actions permissions or API throttling are reported as errors, never converted into a success state.</p>
  </section>;
}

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
          <div><strong>OPECLAX</strong><span>MASTER CONTROL CENTER</span></div>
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
          <div className="cc-breadcrumb"><span>OPECLAX</span><b>/</b>{selected ? selected.name : current.label}</div>
          <div className="cc-top-actions"><span className="cc-env"><i />READ-ONLY GITHUB</span><span className="cc-avatar">OS</span></div>
        </header>

        <div className="cc-content">
          {selected ? (
            <>
              <button className="cc-back-button" onClick={() => setSelectedWorkspace(null)}><ArrowLeft size={15} /> Back to all groups</button>
              <div className="cc-page-heading">
                <div><div className="cc-eyebrow">OPECLAX / WORKSPACE DETAIL</div><h1>{selected.name}</h1><p>{selected.detail}</p></div>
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
                {selected.route ? <a className="cc-open-workspace" href={selected.route} target={selected.route.startsWith("http") ? "_blank" : undefined} rel={selected.route.startsWith("http") ? "noreferrer" : undefined}>Open {selected.name}<ArrowUpRight size={16} /></a> : <div className="cc-security-panel"><LockKeyhole size={20} /><div><strong>Workspace route is not connected yet</strong><p>This group is visible in the Control Center, but its dedicated page or provider connection has not been verified. No working URL is being fabricated.</p></div></div>}
              </section>
              {selected.name === "Cloud Storage" && <section className="cc-section">
                <div className="cc-section-heading"><div><span className="cc-eyebrow">VERIFIED SERVICE LINKS</span><h2>Storage endpoints</h2></div></div>
                <div className="cc-detail-list">
                  <a href="https://storage.ocodejs.studio/api/health" target="_blank" rel="noreferrer"><span className="cc-detail-check" /><span>Worker health endpoint</span><ArrowUpRight size={14} /></a>
                  <a href="https://storage.ocodejs.studio/api/quota" target="_blank" rel="noreferrer"><span className="cc-detail-check" /><span>Storage quota endpoint</span><ArrowUpRight size={14} /></a>
                  <a href="https://storage.ocodejs.studio/#library" target="_blank" rel="noreferrer"><span className="cc-detail-check" /><span>Media library</span><ArrowUpRight size={14} /></a>
                </div>
                <p className="cc-note">Audit snapshot 2026-12-21: public API returned 147 file records; the homepage displayed 2 MP4 videos. Configured quota was 2 TB. These are audit-time values, not live metrics. The Storage CI hostname requires a secret and is not exposed as a browser control.</p>
              </section>}
            </>
          ) : (
            <>
              <div className="cc-page-heading">
                <div><div className="cc-eyebrow">OPECLAX / MASTER CONTROL</div><h1>{active === "overview" ? "OPECLAX Master Control Center" : current.label}</h1><p>Một dashboard quản trị tổng quan cho tất cả nhóm, workspace và hệ thống Sandbox.</p></div>
                <a className="cc-github-link" href="https://github.com/opeclax-sandbox" target="_blank" rel="noreferrer"><GitBranch size={15} /> GitHub organization <ArrowUpRight size={14} /></a>
              </div>

              {active === "overview" && <>
                <section className="cc-metrics">
                  <article><span>WORKSPACE GROUPS</span><strong>{String(workspaces.length).padStart(2, "0")}</strong><small>All groups in one control plane</small></article>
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

              {active === "projects" && <ProjectCoordinator />}

              {active === "approvals" && <ApprovalCenter />}

              {active === "infrastructure" && <section className="cc-section"><div className="cc-section-heading"><div><span className="cc-eyebrow">SERVICE PROVIDERS</span><h2>Infrastructure registry</h2></div></div><div className="cc-infra-grid">{[{name:"Cloudflare",desc:"DNS, Workers, R2, Queues",icon:Cloud},{name:"Vercel",desc:"Web hosting and deployments",icon:Rocket},{name:"Neon / Database",desc:"Managed database services",icon:Database},{name:"Runtime / Sandbox",desc:"PTY, processes and isolated execution",icon:Server}].map((item) => { const Icon=item.icon; return <article key={item.name}><Icon size={19}/><strong>{item.name}</strong><span>{item.desc}</span><StatusPill>Not connected</StatusPill></article>; })}</div><p className="cc-note">No provider connection is asserted until verified.</p></section>}

              {active === "security" && <section className="cc-section"><div className="cc-section-heading"><div><span className="cc-eyebrow">GOVERNANCE</span><h2>Security & audit</h2></div></div><div className="cc-security-panel"><LockKeyhole size={22}/><div><strong>Audit pipeline not configured</strong><p>Access policies, secret references, activity logs and deployment approvals are pending provider verification.</p></div></div><div className="cc-security-grid"><article><ShieldCheck size={18}/><strong>Access control</strong><span>Pending setup</span></article><article><HardDrive size={18}/><strong>Secret management</strong><span>External provider required</span></article><article><Gauge size={18}/><strong>Runtime policies</strong><span>Pending review</span></article><article><Package size={18}/><strong>Artifact integrity</strong><span>Pending setup</span></article></div></section>}
            </>
          )}
          <footer className="cc-footer"><span>OPECLAX MASTER CONTROL CENTER</span><span>Unified overview · integrations pending verification</span></footer>
        </div>
      </section>
    </main>
  );
}
