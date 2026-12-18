# Sanddesk API Contract v1.1

- **Status:** Design contract; not an implementation specification for an already-deployed API.
- **Target branch:** `feat/unified-ecosystem-control-center`
- **Database target:** MySQL through Drizzle ORM (`drizzle-orm/mysql-core`) and `mysql2`.
- **Scope:** Sandbox, Tasks, Workflows, GitHub, and Managed Agents.
- **Migration status:** Not written. No schema migration or runtime implementation is included in this document.

> This document distinguishes verified behavior in inspected source repositories from proposed Sanddesk behavior. A proposed endpoint or lifecycle must not be represented as implemented until code, tests, and runtime behavior verify it.

## 1. Evidence and implementation boundaries

### 1.1 Sanddesk baseline verified in repository

The current Sanddesk server is Express/tRPC. `server/routers.ts` currently registers `system` and `auth`; feature routers are TODO. `server/_core/trpc.ts` defines `publicProcedure`, `protectedProcedure` (requires `ctx.user`) and `adminProcedure` (requires `ctx.user.role === "admin"`). Request context is created in `server/_core/context.ts` and obtains the user through the existing SDK authentication flow.

The database configuration in `server/db.ts` uses Drizzle's MySQL driver and `mysql2/promise`, with `DATABASE_URL`. The checked-in `drizzle/schema.ts` currently declares only `users`. The checked-in initial SQL creates only that table. `drizzle/relations.ts` currently declares no relations.

The existing user table has:
- `id`: MySQL `INT AUTO_INCREMENT PRIMARY KEY`
- `openId`: `VARCHAR(64) NOT NULL UNIQUE`
- `name`: nullable `TEXT`
- `email`: nullable `VARCHAR(320)`
- `loginMethod`: nullable `VARCHAR(64)`
- `role`: enum `user | admin`, default `user`
- `createdAt`, `updatedAt`, `lastSignedIn`: timestamps

Use `users.id` as the internal relational key. Do not use `openId` as the foreign key for new feature tables.

**Evidence limitation:** this is a review of repository schema/configuration, not a live introspection of the connected MySQL database. Production database tables, indexes, migration history, and data volume must be inspected before any migration is authored or applied.

### 1.2 Source repositories inspected

The integration research examined source implementations in:
- Vibe Coding Platform: sandbox status, file, command and log endpoints.
- Coding Agent Platform: tasks, task ownership, sandbox lifecycle and GitHub OAuth.
- Workflow Builder: workflow CRUD, execution history/status/logs and API-key webhook.
- Claude Managed Agents: session creation, message hook, event polling, Vault credentials, MCP OAuth token handling and deletion behavior.

These are reference implementations, not Sanddesk dependencies. Their schemas are not portable as-is: some use PostgreSQL/Neon, while Sanddesk currently uses MySQL.

### 1.3 Status labels used in this contract

- **Verified source behavior:** observed in an inspected source file/route.
- **Proposed Sanddesk contract:** target API or behavior defined here; not yet implemented.
- **Requires decision/verification:** insufficient evidence or a product/security decision remains open.

## 2. Common API rules

### 2.1 Identity and authorization

1. Resolve identity exclusively from the authenticated Sanddesk request context (`ctx.user`).
2. Private procedures use `protectedProcedure`; use `adminProcedure` only for explicitly administrative operations.
3. Never accept a client-supplied `userId` as authorization evidence.
4. Every task, sandbox, workflow, execution, GitHub connection, agent session, event stream and credential operation must enforce ownership on the server.
5. Perform ownership checks before provider calls, file access, command execution, log retrieval, mutation or deletion.
6. A provider resource ID is not proof of ownership.
7. Cross-user reads and writes must fail without disclosing whether another user's resource exists.

### 2.2 Error model

Use tRPC errors with these normalized codes where applicable:

| Code | Meaning |
|---|---|
| `UNAUTHORIZED` | No valid authenticated Sanddesk user |
| `FORBIDDEN` | Authenticated user lacks permission or ownership |
| `NOT_FOUND` | Resource is absent or intentionally concealed by ownership policy |
| `BAD_REQUEST` | Invalid input or malformed request |
| `CONFLICT` | State conflict, duplicate or stale mutation |
| `PRECONDITION_FAILED` | Required lifecycle/state precondition is not met |
| `TOO_MANY_REQUESTS` | Rate limit exceeded |
| `PROVIDER_ERROR` | External provider rejected or failed the operation |
| `TIMEOUT` | Provider operation exceeded its deadline |
| `INTERNAL_SERVER_ERROR` | Unexpected internal failure |

Do not return raw provider errors, access tokens, secrets, environment values, stack traces or sensitive request payloads to clients. Log a correlation ID and sanitized diagnostic metadata.

### 2.3 Pagination and timestamps

- List procedures should use cursor pagination and a bounded `limit`.
- Proposed default limit: 25; proposed maximum: 100. These are contract defaults and must be validated centrally.
- Cursors must be opaque, stable and scoped to the owning user and query.
- Use UTC timestamps in API serialization.
- A cursor must not permit access to another user's records.

### 2.4 Secrets and sensitive data

- Provider tokens and refresh tokens are backend-only and encrypted at rest using authenticated encryption.
- Encryption keys come from server-side environment/secret management, never from the client or repository.
- Never log tokens, authorization headers, cookies, private environment variables or unredacted credential payloads.
- Webhook API keys are shown only at creation/rotation time; persist only a cryptographic hash.
- Redaction must be applied before logs/events are stored or returned, not only in the UI.

## 3. Sandbox API

### 3.1 Proposed procedures

| Procedure | Input | Output intent |
|---|---|---|
| `sandbox.list` | `{ taskId?, provider?, status?, cursor?, limit? }` | Owned sandbox sessions |
| `sandbox.get` | `{ sandboxId }` | Owned sandbox metadata and current state |
| `sandbox.readFile` | `{ sandboxId, path }` | Bounded file content/metadata |
| `sandbox.getCommand` | `{ sandboxId, cmdId }` | Command state and exit metadata |
| `sandbox.getCommandLogs` | `{ sandboxId, cmdId, cursor?, limit? }` | Redacted, paginated/streamed command output |
| `sandbox.start` | `{ taskId, config? }` | Created or started sandbox session |
| `sandbox.stop` | `{ sandboxId }` | Stop result and resulting state |

All operations are private and ownership-scoped. `sandbox.start` must verify ownership of the referenced task before provisioning a provider resource.

### 3.2 Lifecycle

Proposed sandbox states:

`creating → running → stopping → stopped`

Any provider transition may end in `error`. State updates must be idempotent where possible and reconcile against provider truth after ambiguous timeouts.

Proposed command states: `running | completed | failed | unknown`.

### 3.3 Security and limits

- Canonicalize paths and reject traversal, absolute-path escape and symlink escape from the allowed workspace.
- Apply file-size and output-size limits; do not load unbounded files/logs into memory.
- Prefer streaming or cursor pagination for logs.
- Redact secrets before persistence and delivery.
- Enforce command policy, timeout, resource limits and provider-level isolation.
- The Vibe Coding source status route checks actual sandbox activity by running a command; do not substitute a database flag for provider state without documenting it as cached/possibly stale.
- The inspected Vibe Coding file/command routes did not establish complete session ownership checks. Sanddesk must enforce its own ownership boundary before provider calls.

## 4. Tasks API

### 4.1 Proposed procedures

| Procedure | Input | Output intent |
|---|---|---|
| `tasks.list` | `{ cursor?, limit?, status? }` | Owned, non-deleted tasks |
| `tasks.get` | `{ taskId }` | One owned task |
| `tasks.create` | `{ prompt, repoUrl?, branchName?, maxDuration?, keepAlive? }` | New task |
| `tasks.start` | `{ taskId }` | Start task processing |
| `tasks.stop` | `{ taskId }` | Stop task processing |
| `tasks.delete` | `{ taskId }` | Soft-delete task |

### 4.2 Task data and lifecycle

Reference Coding Agent source fields include task identity, owner, prompt/title, repository/branch, selected agent/model, sandbox IDs/URLs, agent session ID, status/progress/logs/error, runtime settings, PR metadata and timestamps. These are reference fields only; do not copy that PostgreSQL schema verbatim.

Source statuses observed: `pending | processing | completed | error | stopped`.

Proposed Sanddesk task states retain those values. Validate every transition server-side.

### 4.3 Deletion semantics

- `tasks.delete` is a soft-delete and records deletion time.
- Soft deletion does **not** implicitly stop or destroy an associated sandbox.
- A separate explicit stop operation is required for runtime termination.
- List queries exclude soft-deleted tasks by default; administrative recovery/audit behavior requires a separate policy.

### 4.4 Ownership

The inspected Coding Agent routes check task ownership for read/update/delete and sandbox lifecycle operations. Sanddesk must preserve this invariant for every task and associated sandbox operation.

## 5. Workflows API

### 5.1 Proposed procedures

| Procedure | Input | Output intent |
|---|---|---|
| `workflows.list` | `{ cursor?, limit? }` | Owned workflows |
| `workflows.get` | `{ workflowId }` | Workflow definition |
| `workflows.create` | `{ name, description?, nodes, edges }` | New workflow |
| `workflows.update` | `{ workflowId, name?, nodes?, edges? }` | Updated definition |
| `workflows.delete` | `{ workflowId }` | Delete workflow, subject to retention policy |
| `workflows.executions.run` | `{ workflowId, input? }` | New execution record |
| `workflows.executions.list` | `{ workflowId, limit?, cursor? }` | Execution history |
| `workflows.executions.status` | `{ executionId }` | Execution and node status |
| `workflows.executions.logs` | `{ executionId, cursor?, limit? }` | Redacted execution logs |
| `workflows.executions.clear` | `{ workflowId }` | Clear execution history only |

The exact `nodes` and `edges` payload schemas must be extracted from the current Workflow Builder source and normalized before implementation. Do not invent or accept arbitrary executable node payloads without validation.

### 5.2 Execution model

Workflow and execution are separate resources. Never substitute `workflowId` for `executionId`.

Proposed execution states: `pending | running | success | error | cancelled`.

Create and persist the execution record before dispatching background execution. Use idempotency/dispatch protection so retries cannot unintentionally launch duplicate runs.

### 5.3 Execution history and deletion

- Clearing execution history deletes associated logs before execution records, in a transaction or equivalent safe sequence.
- Clearing history does not delete the workflow definition.
- Workflow deletion must have an explicit policy for executions, logs and webhook keys (cascade, archive or reject while active); **this policy remains a decision required before implementation**.
- Logs must be redacted before storage and retrieval.

### 5.4 Webhook endpoint

The reference Workflow Builder uses a separate HTTP webhook route, not a session-cookie procedure. It uses an API key with `wfb_` prefix, stores/compares a SHA-256 hash, links the key to a workflow owner, validates a Webhook trigger node and starts an execution.

Proposed Sanddesk route:

`POST /api/webhooks/workflows/:workflowId`

- Authenticate with a workflow-specific bearer key.
- Store only a cryptographic hash; compare in constant time.
- Verify key, workflow ownership and Webhook trigger configuration.
- Validate content type and request body size.
- Apply rate limiting, idempotency key, replay protection, key rotation and revocation.
- Persist execution before acknowledging dispatch.
- Return `{ executionId, status: "running" }` only after durable acceptance.
- Do not use a browser session cookie as a substitute for the webhook key.

## 6. GitHub API

### 6.1 Proposed procedures

| Procedure | Input | Output intent |
|---|---|---|
| `github.connectionStatus` | none | Current user's GitHub connection metadata |
| `github.getAuthorizationUrl` | `{ redirectTo? }` | OAuth authorization URL and state correlation |
| `github.completeOAuth` | OAuth callback data, server-validated | Complete connection |
| `github.disconnect` | `{ confirm: true }` | Disconnect current user's GitHub connection |
| `github.listRepositories` | `{ cursor?, limit? }` | Repositories accessible to connected identity |
| `github.getRepository` | `{ owner, repo }` | Repository metadata after access check |

### 6.2 OAuth security

- OAuth state is random, short-lived, one-use and bound to the authenticated Sanddesk user.
- Reject missing, expired, mismatched or replayed state.
- Validate redirect targets against an allowlist; do not permit open redirects.
- GitHub OAuth grants repository access; it does not replace Sanddesk authentication.
- Encrypt GitHub access/refresh credentials at rest and keep them server-side.
- Disconnect revokes/deletes only the current user's connection and associated credentials, subject to provider revocation support.
- Never transfer tasks, connections, tokens or other account data between users as a side effect of linking a GitHub account.
- If an external GitHub identity is already linked to another Sanddesk user, reject the link and require a separately designed account-recovery/ownership process. Do not silently transfer it.

### 6.3 Reference-source caveat

The inspected Coding Agent callback includes a cross-user account transfer path. Sanddesk must not reproduce that behavior. The proposed contract deliberately requires explicit ownership and conflict handling.

## 7. Managed Agents API

### 7.1 Proposed procedures

| Procedure | Input | Output intent |
|---|---|---|
| `agents.sessions.list` | `{ cursor?, limit? }` | Owned agent sessions |
| `agents.sessions.create` | `{ text }` | Create provider session and workflow |
| `agents.sessions.delete` | `{ sessionId }` | Controlled session teardown |
| `agents.message.send` | `{ sessionId, text }` | Accept a user turn |
| `agents.sessions.transcript` | `{ sessionId }` | Metadata/transcript only as supported |
| `agents.sessions.events` | `{ sessionId, cursor?, limit? }` | Proposed durable event history |
| `agents.credentials.list` | `{}` | Current user's MCP connection metadata |
| `agents.credentials.disconnect` | `{ serverName }` | Disconnect one current-user MCP credential |

The inspected source confirms a sessions list route returning session identifiers/titles/update times, a create route returning internal session/run identifiers, and a message route accepting a session ID and text. The current sessions list is not paginated. The current transcript route was not verified; `transcript` above is therefore a proposed interface and must not be described as source-verified. Persistent `events` and credential list/disconnect APIs are also proposed additions.

### 7.2 Keep identifiers distinct

Persist and return separate identifiers for:
- Sanddesk internal `sessionId`
- Workflow run ID
- Anthropic provider session ID

Never conflate these IDs or accept one in place of another.

### 7.3 Lifecycle

Proposed session lifecycle:

`creating → running → idle | terminated | error`

Proposed turn lifecycle:

`queued → sending → streaming → completed | timeout | error`

A message must not be reported as accepted unless the hook/provider accepted it. If the resume operation fails, return a controlled error and reconcile any pre-updated metadata.

### 7.4 Event streaming and persistence

Verified reference behavior:
- The Claude workflow sends a user message through an event hook.
- It polls Anthropic session events with a page limit of 100.
- It streams received events to a writable stream.
- It treats idle, terminated and deleted provider events as turn completion.
- It polls every three seconds, up to 200 polls per turn.
- The inspected workflow file does not persist the event stream to the application database and does not show pagination beyond the first page.
- The source logs short message snippets to console; Sanddesk must not copy this sensitive logging pattern.

Proposed Sanddesk behavior:
- Persist normalized, redacted events before making them available to clients.
- Use a stable provider event ID plus session scope for deduplication.
- Implement cursor pagination and backfill/reconciliation for provider pages.
- Record turn completion, timeout and provider failure explicitly.
- Do not claim durable transcript/history until storage and retention behavior exist.

### 7.5 Vault and MCP credential lifecycle

Verified reference behavior:
- A Vault is created/reused per user and shared across that user's sessions.
- MCP access tokens are encrypted in the source database.
- Vault credentials are synchronized from configured MCP connections.
- Deleting an MCP token row does not, in the inspected helper, delete its corresponding Vault credential.
- The inspected token lookup does not refresh an expired token.
- Vault creation may race if concurrent requests create a Vault for one user.

Proposed Sanddesk behavior:
- Keep credentials scoped to the owning Sanddesk user.
- Encrypt tokens at rest; refresh and rotate tokens safely where the provider supports it.
- Disconnect removes the user's stored token and matching Vault credential, without affecting another server or user.
- Do not delete a shared user Vault when deleting one session.
- Resolve concurrent Vault creation with uniqueness/locking or safe get-or-create reconciliation.
- Never return raw credentials to the client.

### 7.6 Session deletion

The inspected source DELETE route deletes only the application session row. It does not cancel the workflow, delete the Anthropic session, delete the Vault or remove MCP credentials.

Proposed Sanddesk deletion must be explicit and staged:
1. Verify session ownership.
2. Request workflow cancellation/termination if the workflow provider supports it.
3. Delete the provider session if the provider supports it.
4. Mark or delete the Sanddesk session record according to retention policy.
5. Preserve the shared user Vault and MCP credentials by default.

If provider cleanup fails, retain a cleanup-pending/error state and retry safely; do not claim provider resources were deleted merely because the local row was removed.

### 7.7 Rate limiting and consistency

The inspected source uses an in-memory rate-limit map (10 messages/user/day and 100 globally/day), which is not distributed across instances. Sanddesk should use shared persistent/distributed rate-limit storage.

Session creation must avoid orphaned provider sessions/workflows if database persistence fails. Use a transaction for local records and compensating cleanup for external resources. Message acceptance and state updates must be ordered so failed hook resumes do not falsely report success.

## 8. Proposed MySQL data model map (not DDL)

The following is a logical mapping only. It is not a migration and does not prescribe final column types, index names or foreign-key actions.

| Proposed table | Purpose | Key relationships / notes |
|---|---|---|
| `users` | Existing Sanddesk identity | Reuse existing `users.id`; do not replace auth schema |
| `tasks` | User-owned task metadata/lifecycle | FK to `users.id`; soft-delete timestamp |
| `sandbox_sessions` | Provider sandbox identity/state | FK to user and optionally task; unique provider+provider sandbox ID |
| `sandbox_commands` (optional) | Command metadata/cursors | FK to sandbox session; avoid storing unbounded raw output |
| `workflows` | Workflow definition/owner | FK to `users.id`; validated nodes/edges payload |
| `workflow_executions` | Independent execution lifecycle | FK to workflow and owner; unique idempotency scope as designed |
| `workflow_execution_logs` | Redacted, paginated execution logs | FK to execution; retention policy required |
| `workflow_api_keys` | Webhook key metadata/hash | FK to workflow and owner; hash only, rotation/revocation metadata |
| `github_connections` | GitHub identity and encrypted credentials | FK to user; unique provider identity constraints; no cross-user transfer |
| `agent_sessions` | Sanddesk/Anthropic/workflow identifiers | FK to user; distinct ID columns and cleanup state |
| `agent_session_events` | Durable normalized event history | FK to agent session; dedupe key and cursor/index strategy |
| `mcp_connections` / `mcp_credentials` | MCP connection metadata and encrypted token material | FK to user; unique user+server; Vault credential mapping |

### 8.1 Schema design constraints to settle before migration

- Integer key compatibility with existing `users.id`; choose signedness and width consistently.
- Foreign-key `ON DELETE` behavior for user deletion, task deletion, workflow deletion and retained execution/event history.
- Unique constraints for provider resources, OAuth identities, idempotency keys and provider event IDs.
- Indexes for owner-scoped pagination and status/time filters.
- JSON column use for workflow graph/input/output versus normalized relational tables; validate size and schema before persistence.
- MySQL timestamp precision, UTC convention and nullable lifecycle timestamps.
- Encryption envelope/version fields and key rotation strategy.
- Retention, archival and purge rules for logs/events and deleted records.
- Maximum lengths and normalization rules for provider IDs, repository URLs, branch names and server names.
- Transaction boundaries and compensation strategy for external provider calls.
- Live database introspection and backup/restore plan before applying any migration.

## 9. Required security and behavior tests

Before implementation is considered ready, add tests for:

1. User A cannot read or mutate User B's sandbox.
2. User A cannot read or mutate User B's task.
3. User A cannot read or mutate User B's workflow or execution.
4. User A cannot read or mutate User B's agent session, event stream or MCP credential.
5. GitHub token isolation and encrypted-at-rest handling.
6. OAuth state reuse, mismatch and expiry are rejected.
7. Linking an identity already owned by another user does not transfer data.
8. Webhook key mismatch/invalid key is rejected; only a valid key for the correct workflow is accepted.
9. Workflow without a Webhook trigger cannot be invoked by webhook.
10. Webhook idempotency/replay and rate limits work under concurrent requests.
11. Logs/events redact tokens and secrets before storage and delivery.
12. Task soft-delete does not stop the sandbox.
13. Clearing execution history does not delete the workflow.
14. Provider timeout and partial failure produce controlled, reconcilable states.
15. MCP token refresh/rotation and disconnect affect only the selected user's matching credential.
16. Agent session deletion does not delete the shared Vault or unrelated credentials.
17. Failed message-hook resume is not reported as an accepted message.
18. Event cursor pagination and deduplication are stable.
19. Session creation failure compensates for already-created provider resources.
20. Existing `auth.me` and `auth.logout` behavior remains unchanged.

## 10. Implementation and migration gates

Do not start migrations or feature implementation until all gates are satisfied:

- [ ] Inspect the live MySQL schema and migration history; compare with checked-in Drizzle schema.
- [ ] Confirm the exact Workflow Builder node/edge schema and supported trigger/integration types.
- [ ] Decide deletion/retention/cascade policies for workflows, executions, logs, tasks, sessions and events.
- [ ] Decide whether provider event history is required and define retention/stream semantics.
- [ ] Define provider cleanup capabilities and retry behavior for Vercel Sandbox, workflow runner and Anthropic sessions.
- [ ] Define GitHub/MCP token encryption, refresh, revocation and key rotation.
- [ ] Define indexes, unique constraints, FK actions and transaction/compensation boundaries.
- [ ] Review the final API request/response schemas and error mapping.
- [ ] Approve a separate migration plan with backup, rollout and rollback.
- [ ] Implement and test on the feature branch only; retain Preview-only deployment restrictions.

## 11. Current repository change boundary

This document records the proposed API contract and the inspected schema/source findings. It does not add API routers, database tables, migrations, provider clients, OAuth handlers, webhook handlers, UI changes or environment variables.

The intended integration branch remains `feat/unified-ecosystem-control-center`. Pull request #8 must remain open and unmerged. No production deployment or promotion is authorized by this contract.
