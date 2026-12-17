# Sanddesk IDE Preview configuration

The IDE is pinned to `opeclax-sandbox/Sanddesk-OS` and branch `feat/unified-ecosystem-control-center`. The Explorer cannot select another repository or write to `main`.

## Required Vercel Preview variables

- `GITHUB_TOKEN`: fine-grained GitHub token scoped only to this repository, with **Contents: Read and write**. The token stays server-side; never prefix it with `VITE_`.

The Explorer reads the Git tree and individual text files through Vercel Functions. Access to both Explorer and Apply is enforced by the project's Vercel SSO deployment protection (currently enabled for all deployment types); do not disable or bypass that protection. These two routes no longer verify Manus session JWTs and do not read `MANUS_JWT_SECRET` or `MANUS_PROJECT_ID`. The no-key Agent does not generate patches. Copilot local mode performs deterministic pattern checks and source preview only; users can edit files directly, stage local edits into a review diff, and apply the reviewed changes through the protected GitHub workflow. Apply creates one Git commit using Git Data API and updates only the pinned feature branch with a non-force ref update. Every apply request includes the exact base commit SHA; stale proposals are rejected. Create/update/delete paths are checked against the current branch tree before commit.

## Terminal runtime

The IDE terminal uses `BrowserVirtualRuntime`, a deterministic browser-side command simulator. It is not a Linux VM, does not execute host shell commands, and does not provision a paid sandbox.

## Preview-only safeguards

- Keep the Vercel environment variables scoped to **Preview** for this feature branch.
- Do not expose `GITHUB_TOKEN` or any server-side credential to client-side code.
- The terminal sandbox has network access for package installation and developer workflows, but remains isolated from the Vercel Function and its secrets.
- The GitHub write API can update only the feature branch above. No Production deploy, branch merge, or `main` write is part of this workflow.