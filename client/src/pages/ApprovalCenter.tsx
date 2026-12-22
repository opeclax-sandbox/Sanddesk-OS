import { useMemo, useState } from "react";
import { AlertTriangle, Check, Clock3, ClipboardCheck, Plus, ShieldCheck, X } from "lucide-react";
import { trpc } from "../lib/trpc";
import { independentProjects } from "../data/projectRegistry";
import "./ApprovalCenter.css";

const kinds = [
  ["code", "Code changes"], ["project_update", "Project update"], ["data", "Data operation"],
  ["deployment", "Deployment"], ["publishing", "Publishing"], ["access", "Access / permissions"],
  ["sync", "Data synchronization"], ["configuration", "Configuration"],
] as const;

export default function ApprovalCenter() {
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [kind, setKind] = useState<(typeof kinds)[number][0]>("project_update");
  const [projectId, setProjectId] = useState(independentProjects[0]?.id ?? "sanddesk-os");
  const [repository, setRepository] = useState("");
  const [environment, setEnvironment] = useState<"preview" | "production" | "other">("preview");
  const [targetUrl, setTargetUrl] = useState("");
  const [decisionNote, setDecisionNote] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberRole, setMemberRole] = useState<"approver" | "viewer">("approver");
  const [feedback, setFeedback] = useState<string | null>(null);

  const utils = trpc.useUtils();
  const access = trpc.approvalCenter.access.useQuery(undefined, { retry: false });
  const canSubmit = access.data?.role === "owner" || access.data?.role === "approver";
  const canDecide = canSubmit;
  const requests = trpc.approvalCenter.list.useQuery(undefined, { retry: false, refetchOnWindowFocus: false });
  const members = trpc.approvalCenter.members.useQuery(undefined, { retry: false, refetchOnWindowFocus: false });
  const audit = trpc.approvalCenter.audit.useQuery(undefined, { retry: false, refetchOnWindowFocus: false });
  const createRequest = trpc.approvalCenter.create.useMutation({
    onSuccess: async () => { setTitle(""); setSummary(""); setTargetUrl(""); setFeedback("Request submitted to the approval queue."); await utils.approvalCenter.list.invalidate(); },
    onError: error => setFeedback(error.message),
  });
  const decide = trpc.approvalCenter.decide.useMutation({
    onSuccess: async result => { setFeedback("Request marked " + result.status + ". No external operation was executed."); await Promise.all([utils.approvalCenter.list.invalidate(), utils.approvalCenter.audit.invalidate()]); },
    onError: error => setFeedback(error.message),
  });
  const addMember = trpc.approvalCenter.addMember.useMutation({
    onSuccess: async () => { setMemberEmail(""); setFeedback("Team member access updated."); await Promise.all([utils.approvalCenter.members.invalidate(), utils.approvalCenter.audit.invalidate()]); },
    onError: error => setFeedback(error.message),
  });
  const removeMember = trpc.approvalCenter.removeMember.useMutation({
    onSuccess: async () => { setFeedback("Team member access revoked."); await Promise.all([utils.approvalCenter.members.invalidate(), utils.approvalCenter.audit.invalidate()]); },
    onError: error => setFeedback(error.message),
  });

  const rows = requests.data ?? [];
  const counts = useMemo(() => ({
    pending: rows.filter(row => row.status === "pending").length,
    approved: rows.filter(row => row.status === "approved").length,
    rejected: rows.filter(row => row.status === "rejected").length,
  }), [rows]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const selected = independentProjects.find(project => project.id === projectId);
    createRequest.mutate({
      title, summary, kind, projectId,
      repository: repository.trim() || (selected ? selected.owner + "/" + selected.repository : undefined),
      environment, targetUrl: targetUrl.trim() || undefined,
    });
  };

  return <section className="approval-shell">
    <header className="approval-heading">
      <div><span className="approval-eyebrow">GOVERNANCE / CHANGE CONTROL</span><h2>Approval Center</h2><p>One queue for code, data, access, publishing, synchronization and deployment requests.</p></div>
      <span className="approval-secure"><ShieldCheck size={14}/> TEAM CONTROL</span>
    </header>

    <div className="approval-metrics">
      <article><span>WAITING</span><strong>{counts.pending}</strong></article>
      <article><span>APPROVED</span><strong>{counts.approved}</strong></article>
      <article><span>REJECTED</span><strong>{counts.rejected}</strong></article>
      <article><span>RECENT RECORDS</span><strong>{rows.length}</strong></article>
    </div>

    {feedback && <div className="approval-feedback" role="status">{feedback}<button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss message"><X size={14}/></button></div>}

    <div className="approval-columns">
      {canSubmit ? <form className="approval-panel" onSubmit={submit}>
        <div className="approval-panel-title"><div><span className="approval-eyebrow">NEW REQUEST</span><h3>Submit for approval</h3></div><Plus size={17}/></div>
        <label>Request title<input required minLength={3} maxLength={180} value={title} onChange={event => setTitle(event.target.value)} placeholder="e.g. Publish HXX Preview update"/></label>
        <label>Project<select value={projectId} onChange={event => setProjectId(event.target.value)}>{independentProjects.map(project => <option key={project.id} value={project.id}>{project.repository}</option>)}<option value="sanddesk-os">Sanddesk-OS / Control Center</option></select></label>
        <label>Request category<select value={kind} onChange={event => setKind(event.target.value as typeof kind)}>{kinds.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>Environment<select value={environment} onChange={event => setEnvironment(event.target.value as typeof environment)}><option value="preview">Preview</option><option value="production">Production (owner approval required)</option><option value="other">Other / not applicable</option></select></label>
        <label>Repository (optional)<input value={repository} onChange={event => setRepository(event.target.value)} placeholder="owner/repository"/></label>
        <label>Target URL (optional)<input type="url" value={targetUrl} onChange={event => setTargetUrl(event.target.value)} placeholder="https://..."/></label>
        <label>Change details<textarea required minLength={3} maxLength={5000} rows={4} value={summary} onChange={event => setSummary(event.target.value)} placeholder="Describe what will change, expected impact, validation and rollback plan."/></label>
        <button className="approval-primary" type="submit" disabled={createRequest.isPending}><Plus size={15}/>{createRequest.isPending ? "Submitting…" : "Submit request"}</button>
        <p className="approval-hint">Submitting creates a review record only. It does not merge code, change data, grant access, publish content or deploy anything.</p>
      </form> : <div className="approval-panel"><div className="approval-panel-title"><div><span className="approval-eyebrow">SUBMISSION ACCESS</span><h3>Team review</h3></div><ShieldCheck size={17}/></div><p className="approval-hint">{access.isLoading ? "Checking team permissions…" : access.error ? access.error.message : "Your role is read-only. An owner must assign Approver access before you can submit requests."}</p></div>}

      <div className="approval-panel">
        <div className="approval-panel-title"><div><span className="approval-eyebrow">DECISION QUEUE</span><h3>Requests</h3></div><button type="button" className="approval-refresh" onClick={() => void requests.refetch()}>Refresh</button></div>
        {requests.isLoading && <p className="approval-empty">Loading approval queue…</p>}
        {requests.error && <p className="approval-error"><AlertTriangle size={14}/>{requests.error.message}</p>}
        {!requests.isLoading && !requests.error && rows.length === 0 && <p className="approval-empty">No approval requests have been submitted.</p>}
        <div className="approval-request-list">
          {rows.map(row => <article className="approval-request" key={row.id}>
            <div className="approval-request-top"><span className={"approval-state is-" + row.status}>{row.status === "pending" ? <Clock3 size={12}/> : row.status === "approved" ? <Check size={12}/> : <X size={12}/>} {row.status}</span><time>{new Date(row.createdAt).toLocaleString()}</time></div>
            <h4>{row.title}</h4><p>{row.summary}</p>
            <div className="approval-tags"><span>{row.projectId}</span><span>{row.kind.replaceAll("_"," ")}</span><span>{row.environment}</span></div>
            {row.repository && <code className="approval-repo">{row.repository}</code>}
            {row.targetUrl && <a className="approval-target" href={row.targetUrl} target="_blank" rel="noreferrer">Open target</a>}
            {row.decisionNote && <p className="approval-decision-note">Decision note: {row.decisionNote}</p>}
            {row.status === "pending" && canDecide && (row.environment !== "production" || access.data?.role === "owner") && <div className="approval-actions"><input aria-label="Decision note" value={decisionNote} onChange={event => setDecisionNote(event.target.value)} placeholder="Decision note (optional)"/><button type="button" onClick={() => decide.mutate({id:row.id,decision:"approved",note:decisionNote || undefined})} disabled={decide.isPending}>Approve</button><button type="button" className="is-reject" onClick={() => decide.mutate({id:row.id,decision:"rejected",note:decisionNote || undefined})} disabled={decide.isPending}>Reject</button></div>}
            {row.status === "pending" && (!canDecide || (row.environment === "production" && access.data?.role !== "owner")) && <p className="approval-owner-only">{row.environment === "production" && canDecide ? "Only the account owner can approve Production requests." : "Your team role is read-only; an approver must make this decision."}</p>}
            {row.environment === "production" && row.status === "pending" && <p className="approval-owner-only"><ShieldCheck size={12}/> Only the account owner can approve Production requests.</p>}
          </article>)}
        </div>
      </div>
    </div>

    <section className="approval-panel approval-team-panel">
      <div className="approval-panel-title"><div><span className="approval-eyebrow">TEAM PERMISSIONS</span><h3>Approvers and viewers</h3></div><ShieldCheck size={17}/></div>
      {members.error ? <p className="approval-hint">Team membership management is visible to the account owner only.</p> : <>
        <form className="approval-member-form" onSubmit={event => {event.preventDefault();addMember.mutate({email:memberEmail,role:memberRole});}}>
          <input type="email" required value={memberEmail} onChange={event=>setMemberEmail(event.target.value)} placeholder="Existing Sanddesk account email"/>
          <select value={memberRole} onChange={event=>setMemberRole(event.target.value as typeof memberRole)}><option value="approver">Approver</option><option value="viewer">Viewer only</option></select>
          <button type="submit" disabled={addMember.isPending}>Add member</button>
        </form>
        <p className="approval-hint">Members must already have a Sanddesk account. Account owners retain full control. Viewers can read; approvers can submit and decide non-Production requests. Production decisions remain owner-only.</p>
        <div className="approval-member-list">{(members.data ?? []).map(member=><article key={member.id}><div><strong>{member.name || member.email || "Team member"}</strong><small>{member.email} · {member.role}{member.active ? "" : " · inactive"}</small></div>{member.active && <button type="button" onClick={()=>removeMember.mutate({userId:member.userId})} disabled={removeMember.isPending}>Revoke</button>}</article>)}</div>
      </>}
    </section>

    <section className="approval-panel approval-audit-panel">
      <div className="approval-panel-title"><div><span className="approval-eyebrow">APPEND-ONLY EVENT HISTORY</span><h3>Approval audit trail</h3></div></div>
      {audit.error ? <p className="approval-hint">Audit history is available to the account owner only.</p> : (audit.data ?? []).map(event=><article className="approval-audit-row" key={event.id}><span>{event.action}</span><time>{new Date(event.createdAt).toLocaleString()}</time></article>)}
    </section>
  </section>;
}
