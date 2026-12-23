# OPECLAX Sandbox — Agentic Platform Integration Plan

Status: architecture baseline for Preview implementation. This document does not claim that upstream repositories have been imported or that their runtimes are already connected.

## Product objective

Evolve OPECLAX Sandbox from a desktop-like cloud sandbox into a modular agentic workspace. The ten upstream repositories are capability references and optional adapters, not ten applications to bundle into one process.

## Capability mapping

| Upstream project | Capability to adapt | OPECLAX destination |
| --- | --- | --- |
| [showlab/WorldGUI](https://github.com/showlab/WorldGUI) | GUI perception, state-aware planning, step validation, action evaluation | Computer Use adapter; screenshot/OCR observations and approval-gated actions |
| [seaninai/multiagents-workflow](https://github.com/seaninai/multiagents-workflow) | Role separation, research fan-out, independent review, evidence ledger, visual acceptance | Multi-Agent Orchestrator and evidence gates |
| [autonomous-ai/Personal-AI-Computer](https://github.com/autonomous-ai/Personal-AI-Computer) | Local-first personal AI computer / self-hosted inference concept | Local Runtime connector; hardware is not a cloud dependency |
| [mochistudio-vn/kitviet](https://github.com/mochistudio-vn/kitviet) | Vietnamese occupational skills, constrained agent roles, document generation | Vietnamese Skills Library and document workflows |
| [aipoch/open-science](https://github.com/aipoch/open-science) | Reproducible research packages, model-agnostic research workbench, traceable artifacts | Research Workbench and artifact provenance |
| [illodev/workfile](https://github.com/illodev/workfile) | Repository-native work/docs/history/project memory | Workspace Memory adapter; Markdown/repository remains canonical |
| [tobiassteidle/AgenticAI_ND_P2_Agentic-Workflow-for-Project-Management](https://github.com/tobiassteidle/AgenticAI_ND_P2_Agentic-Workflow-for-Project-Management) | Project decomposition, user stories, task planning and PM agent patterns | Project Manager workflow templates |
| [sim-agent/des_agent](https://github.com/sim-agent/des_agent) | MCP-based planning and self-reflection for simulation experiments | Simulation Agent template and MCP connector |
| [kalpthakkar/Agentic-AI-Workflows](https://github.com/kalpthakkar/Agentic-AI-Workflows) | ReAct/Reflexion, planner-executor, tool routing, reusable workflow templates | Workflow Studio template catalog |
| [EstebanGameDevelopment/WorfkflowSimulator](https://github.com/EstebanGameDevelopment/WorfkflowSimulator) | Workflow simulation concept | Visual workflow simulator; implementation details require source audit |

## Target architecture

1. **Desktop Shell** — existing Terminal, Files, Code, Settings and app launcher remain the user-facing shell.
2. **Workspace API** — one typed API boundary for workspaces, files, projects, workflows, agents, runs and artifacts.
3. **Orchestrator** — explicit workflow state machine: draft → validate → approve → execute → review → completed/failed.
4. **Agent Runtime** — isolated workers, one role per agent, bounded concurrency, timeouts, retry budgets and cancellation.
5. **Tool Gateway** — capability registry for filesystem, terminal, browser, MCP and external APIs. Every tool declares scope and permissions.
6. **Evidence & Memory** — append-only run events, source references, artifact hashes and repository-native project records.
7. **Adapters** — optional connectors for GUI computer-use, local model runtimes, research, Vietnamese skills and simulation.

## Initial user-facing modules

- **Agent Hub:** create agents from role templates; view capabilities, status and permission scope.
- **Workflow Studio:** visual node editor, reusable templates, validation, dry-run simulation and version history.
- **Run Center:** queued/running/paused/failed/completed runs, live step log, retry and cancel.
- **Computer Use:** screenshot observation and proposed GUI actions; explicit approval before consequential actions.
- **Research Workbench:** source collection, claim/evidence table, document comparison and exportable research package.
- **Skills Library:** Vietnamese and general-purpose skill catalog with version, provenance and permission declarations.
- **Project Manager:** convert briefs into epics, user stories, tasks, dependencies and progress reports.
- **Workspace Memory:** searchable project docs, work history, decisions and artifacts.

## Shared contracts

All adapters must implement versioned contracts rather than importing each other's internal state:

- AgentManifest: id, version, role, input/output schemas, tool scopes, resource limits.
- WorkflowDefinition: id, version, nodes, edges, input schema, approval checkpoints.
- RunRecord: id, workflow version, status, timestamps, initiating user and cancellation state.
- RunEvent: sequence, step id, event type, timestamp, redacted payload and evidence references.
- ArtifactRecord: id, media type, checksum, storage reference, provenance and retention policy.
- ToolCapability: name, input schema, permission scope, risk level, timeout and audit policy.

## Security and execution boundaries

- Never execute unreviewed upstream code inside the web app or Cloudflare request handler.
- GUI automation and desktop control must run on an explicitly enrolled user-owned runner; a Pages/Workers Preview cannot directly control the user's iPhone or a remote desktop.
- Run untrusted code only in a disposable isolated runtime with CPU, memory, filesystem and network limits.
- Default all integrations to read-only and dry-run. Require explicit approval for writes, shell commands, external sends, deployments and destructive actions.
- Keep credentials in provider secret stores; never place tokens in repository files, browser bundles, logs or artifacts.
- Apply per-workspace authorization, tool allowlists, rate limits, bounded retries and complete audit trails.
- No paid model, GPU or hosted service is enabled by default; connectors must expose cost and quota before activation.

## Delivery sequence

### Phase 0 — foundation
- Define contracts, permission model, event schema and adapter registry.
- Inventory existing server routes, database schema, authentication and current sandbox execution boundary.
- Produce a threat model and dependency/license inventory for every upstream repository.

### Phase 1 — usable workflow MVP
- Agent Hub with fixed role templates.
- Workflow Studio with a small set of deterministic node types.
- Dry-run executor, run history, event log and artifact index.
- Project Manager templates and Vietnamese Skills catalog as metadata-first packs.

### Phase 2 — integrations
- MCP tool gateway and DES-style simulation adapter.
- Research/evidence workbench and repository-native memory.
- Local model connector with explicit endpoint enrollment.

### Phase 3 — computer use
- Separate enrolled runner, screenshot/observation protocol, planner/critic/step-check/actor-critic loop.
- User confirmation gates and visual acceptance tests.
- Never expose arbitrary desktop control to a public unauthenticated endpoint.

## Acceptance criteria

- Existing desktop shell and Cloud Sandbox routes continue to work.
- Workflow definitions are schema-validated and versioned.
- Dry-run cannot invoke external write tools.
- Every run has ordered events, a terminal status and attributable artifacts.
- Cancellation, timeout, retry limits and permission denial are tested.
- Computer-use actions are disabled until a runner is enrolled and an approval policy is configured.
- Type-check, tests, production build and Preview smoke tests pass on the exact PR commit.

## Upstream reuse policy

This integration starts from documented capabilities and adapter contracts. No source code, assets, prompts, datasets or packaged binaries are copied in this phase. Before importing any implementation, verify the exact repository license and notices at the pinned commit, dependencies, security posture and compatibility. The upstream README may describe capabilities; it is not a substitute for a license grant.
