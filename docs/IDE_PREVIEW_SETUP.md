# Sanddesk IDE Preview setup

This guide configures the Preview deployment for the `feat/unified-ecosystem-control-center` branch. Do not add these values to client-side variables or commit secrets to Git.

## 1. Configure Vercel Preview environment variables

Open the `sanddesk-os` project in Vercel, then Settings → Environment Variables. Add each variable with the **Preview** target and restrict it to the feature branch where Vercel offers a Git-branch selector.

| Variable | Purpose |
|---|---|
| `MANUS_PROJECT_ID` | Expected application ID in signed session claims |
| `MANUS_JWT_SECRET` | Server-side HS256 session verification secret |
| `GITHUB_TOKEN` | Fine-grained GitHub token used by the IDE repository API |
| `MANUS_API_URL` | AI provider endpoint used by the server runtime |
| `MANUS_API_KEY` | Server-side AI provider credential |

Keep existing `DATABASE_URL` and `SANDBOX_DATABASE_URL` unchanged. Do not expose any of the variables with a `VITE_` prefix.

## 2. GitHub token scope

Create a fine-grained token restricted to `opeclax-sandbox/Sanddesk-OS`. Grant **Contents: Read and write** only. The token is used server-side by the GitHub Explorer and reviewed-patch endpoint. Do not grant organization administration, Actions administration, or access to unrelated repositories.

## 3. Redeploy Preview

After saving variables, trigger a new deployment for `feat/unified-ecosystem-control-center`. The current deployment will not automatically receive newly added environment variables.

## 4. Runtime verification checklist

Run these checks only after the new Preview is READY and the user can sign in:

1. Open `/ide`; confirm the existing signed-in session is recognized.
2. Load the repository tree and verify the repository and branch shown are `opeclax-sandbox/Sanddesk-OS` and `feat/unified-ecosystem-control-center`.
3. Open a text file and confirm the editor displays its contents.
4. Ask Copilot a question; confirm the response is returned by the server API.
5. Ask Agent to prepare a small change; inspect the diff and confirm no write occurs before explicit Apply.
6. Apply only a reviewed test change; verify the new commit appears on the feature branch and not on `main`.
7. Verify the IDE terminal is explicitly labelled **browser-virtual**. Run only allowlisted preview commands such as `help`, `pwd`, `ls`, `cd`, `cat`, `mkdir`, and `touch`. Do not expect `pnpm`, `git`, `node`, network access, Linux processes, or a persistent VM. Run typecheck, tests, and builds through the repository's GitHub Actions workflow instead.
8. Confirm the Preview remains isolated from Production.

## 5. Current known limitations

- Vercel Deployment Protection can block automated verification until the connected Vercel account is authorized for this project/team.
- The IDE terminal is browser-virtual only; it does not execute Linux commands. GitHub Actions is the execution environment for typecheck, tests, and builds.
- Runtime integration checks for GitHub and AI remain incomplete until the Preview variables are configured and a signed-in test session is available.
- PR #8 must remain open and unmerged. Do not promote to Production without separate approval.
