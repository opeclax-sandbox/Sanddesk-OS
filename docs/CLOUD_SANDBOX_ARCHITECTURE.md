# OPECLAX Cloud Sandbox — Preview architecture

## Scope

This branch adds a browser-only Cloud Sandbox workspace preview at `/cloud`. It does not provision a VM, execute host commands, expose SSH, persist user files, or connect to a production runtime.

## Layers

1. **OPECLAX shell** — React workspace UI and navigation.
2. **Workspace model** — in-memory file and folder entries for the current browser session.
3. **Safe shell preview** — a deliberately small command interpreter. Unknown commands fail closed.
4. **Configuration editor** — JSON parse validation and in-memory save.
5. **Runtime adapter contract (next phase)** — provider interface for either `just-bash` (virtual filesystem) or a separately isolated Linux microVM.

## Upstream project roles

- `zskbot/just-bash`: candidate virtual shell. Browser compatibility and unavailable Node-only features must be respected; this is not a Linux kernel or VM.
- `zskbot/visual-json`: candidate schema-aware React editor. Integrate its published package only after package exports, license, peer dependencies and bundle impact are verified.
- `vercel-labs/sandcastle`: UX/architecture reference only. It is a proof-of-concept built around Vercel Sandbox microVMs, Neon and multiple sandbox services; do not copy its paid/provider-specific runtime assumptions into the $0 Preview.
- Existing OPECLAX terminal runtime sample: dedicated Docker host only, optional and not enabled in this branch.

## Security boundaries

- No arbitrary host process execution from the browser.
- No shell-to-server bridge or unauthenticated WebSocket.
- No secrets in client bundles.
- The Preview shell reports its mode honestly and rejects unsupported commands.
- Real VM support requires authenticated session binding, per-workspace isolation, quotas, network policy, lifecycle cleanup, audit logs, and provider cost approval.

## Next validation

- Run `pnpm install --frozen-lockfile`, `pnpm check`, `pnpm test`, `pnpm build`.
- Open `/cloud` on desktop and iPhone Safari.
- Verify command allowlist, file CRUD, JSON validation, and reset behavior.
- Only then evaluate a free-tier real runtime. No Production deploy, DNS change, or PR merge is authorized by this branch.
