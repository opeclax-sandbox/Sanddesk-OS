# Sanddesk IDE Preview configuration

The IDE is pinned to `opeclax-sandbox/Sanddesk-OS` and branch `feat/unified-ecosystem-control-center`. The Explorer cannot select another repository or write to `main`.

## Required Vercel Preview variables

- `GITHUB_TOKEN`: fine-grained GitHub token scoped only to this repository, with **Contents: Read and write**. The token stays server-side; never prefix it with `VITE_`.
- Existing AI provider variables: `MANUS_API_URL`, `MANUS_API_KEY`.

The Explorer reads the Git tree and individual text files through Vercel Functions. Access to both Explorer and Apply is enforced by the project's Vercel SSO deployment protection (currently enabled for all deployment types); do not disable or bypass that protection. These two routes no longer verify Manus session JWTs and do not read `MANUS_JWT_SECRET` or `MANUS_PROJECT_ID`. Agent produces structured file changes that the UI renders as a unified diff. Apply creates one Git commit using Git Data API and updates only the pinned feature branch with a non-force ref update. Every apply request includes the exact base commit SHA; stale proposals are rejected. Create/update/delete paths are checked against the current branch tree before commit.

## Terminal runtime

The terminal uses `@vercel/sandbox` and Vercel Sandbox's isolated Firecracker microVMs. A separate persistent sandbox is created per signed-in user and initialized from the public feature branch. Commands execute in the VM, not inside the Vercel Function process. Each request is capped at 45 seconds and output is bounded. No Manus, database, Vercel, or GitHub application secrets are passed into the VM.

Vercel Sandbox uses deployment OIDC automatically when the SDK runs inside a Vercel Function. The sandbox itself does not inherit the caller's environment variables. See the [Vercel Sandbox documentation](https://vercel.com/docs/sandbox).

## Preview-only safeguards

- Keep the Vercel environment variables scoped to **Preview** for this feature branch.
- Do not add GitHub tokens or Manus secrets to client-side variables or sandbox environments.
- The terminal sandbox has network access for package installation and developer workflows, but remains isolated from the Vercel Function and its secrets.
- The GitHub write API can update only the feature branch above. No Production deploy, branch merge, or `main` write is part of this workflow.