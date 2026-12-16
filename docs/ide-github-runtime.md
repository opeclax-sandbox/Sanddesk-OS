# Sanddesk IDE Preview configuration

The IDE is intentionally pinned to `opeclax-sandbox/Sanddesk-OS` and branch `feat/unified-ecosystem-control-center`. It cannot select another repository or write to `main`.

## Required Vercel Preview variables

- `GITHUB_TOKEN`: fine-grained GitHub token scoped only to this repository, with **Contents: Read and write**. Keep it server-side; never prefix it with `VITE_`.
- Existing Manus session variables: `MANUS_PROJECT_ID`, `MANUS_JWT_SECRET`.
- Existing AI provider variables: `MANUS_API_URL`, `MANUS_API_KEY`.

The Explorer reads the Git tree and individual text files through authenticated Vercel Functions. Agent produces structured file changes that the UI displays as a unified diff. Apply creates one Git commit using Git Data API and updates only the pinned feature branch with a non-force ref update. The request must include the exact base commit SHA, preventing stale patches from overwriting newer commits.

## Terminal

Terminal execution must run in an isolated Vercel Sandbox microVM, never in the Vercel Function process. Configure the Vercel Sandbox SDK and OIDC/project access in a separate Preview-only step. Do not expose application environment variables, GitHub credentials, database credentials, or Manus keys inside the sandbox.
