# Cloudflare Pages Preview Admin Authentication

The `sanddesk-os-preview` Pages project serves the static React application and runs the admin authentication endpoints as Pages Functions.

## Preview-only environment variables

Configure these in the Pages project's Preview environment. Do not configure them in Production.

- `ADMIN_USERNAME`: admin login name.
- `ADMIN_PASSWORD_HASH`: PBKDF2-SHA-256 encoded value in the format `pbkdf2$iterations$salt$hash`.
- `ADMIN_SESSION_SECRET`: high-entropy signing secret used for the HttpOnly session cookie.

Secrets must be configured in the Cloudflare dashboard/API and must never be committed to Git.

## Routes

- `POST /api/admin/login`: verifies credentials and issues an eight-hour Secure, HttpOnly, SameSite=Lax cookie.
- `GET /api/admin/me`: validates the signed cookie and returns the admin role.
- `POST /api/admin/logout`: clears the session cookie.
- `functions/_middleware.ts`: redirects unauthenticated requests for protected application routes to `/login`.

The login limiter is isolate-local. For stronger distributed abuse protection, bind a persistent rate-limit service (for example a Durable Object) before public production use.

## Deployment scope

The `feat/admin-login-gate` branch is a Preview branch. The Pages project keeps Production deployments disabled. This change does not merge the branch or deploy Production.
