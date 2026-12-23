# Cloudflare Pages Preview

Project: `opeclax-cloud-sandbox-preview`

- Preview branch: `feat/cloud-sandbox-preview`
- Production branch: `main`
- Production deployments: disabled
- Build command: `pnpm install --frozen-lockfile && pnpm run build:static`
- Output directory: `dist/public`
- Custom domains and DNS: not configured

This Pages project is an isolated review environment. It serves the browser-only Cloud Sandbox preview; it does not provision a Linux VM, SSH host, persistent workspace, database, or production runtime.

- Preview auto-deployments are restricted to `feat/cloud-sandbox-preview` (`preview_deployment_setting: custom`).
- Production deployments remain disabled; `main` is not an allowed preview branch.
