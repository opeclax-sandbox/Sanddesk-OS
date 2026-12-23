# Cloudflare Pages Preview Admin Authentication

The `sanddesk-os-preview` Pages project serves the static React application and runs the admin authentication endpoints as Pages Functions.

## Preview-only environment variables

Configure these in the Pages project's Preview environment. Do not configure them in Production.

- `ADMIN_USERNAME`: the exact admin login name.
- `ADMIN_PASSWORD_HASH`: PBKDF2-SHA-256 encoded value in the format `pbkdf2$iterations$salt$hash`. Use 100,000–1,000,000 iterations, a base64url-encoded salt, and a 32-byte base64url-encoded derived key.
- `ADMIN_SESSION_SECRET`: high-entropy signing secret used for the admin JWT. The same secret must be configured as `ADMIN_SESSION_SECRET` on the Vercel Preview deployment for branch `feat/admin-login-gate` when that backend validates this session.

Secrets must be configured in Cloudflare and the backend runtime; never commit their values to Git or expose them through browser configuration.

## Shared session contract

Pages Functions and the Express backend use the same contract:

- Cookie name: `webdev_app_session` (the shared `COOKIE_NAME`).
- Token: HS256 JWT with `openId=sanddesk-admin`, `appId=sanddesk-admin`, `name=Administrator`, and an eight-hour expiry.
- Signing key: `ADMIN_SESSION_SECRET` (or the backend's existing `MANUS_JWT_SECRET` when configured).
- Cookie: Secure, HttpOnly, Path=/, SameSite=None.

The backend SDK already recognizes the signed `sanddesk-admin` identity and maps it to the admin role. The Pages-only legacy `sanddesk_admin` HMAC cookie is not compatible with the backend SDK and must not be reintroduced.

## Routes

- `POST /api/admin/login`: validates the configured username and PBKDF2 hash, then issues the shared JWT cookie.
- `GET /api/admin/me`: validates the shared JWT cookie.
- `POST /api/admin/logout`: clears the shared JWT cookie.
- `functions/_middleware.ts`: redirects unauthenticated requests for protected application routes to `/login`.

If any required Preview variable is missing, login returns HTTP 503 with a configuration error. A configured but incorrect username/password returns HTTP 401. The login limiter is isolate-local; use a persistent rate-limit service before public production use.

## Credential setup and verification

The application does not contain a default admin account or password. Preview credential changes require a fresh Pages deployment before they become active. Set the Preview variables explicitly. Generate the PBKDF2 hash outside the repository, then store the one-way verifier as a Preview-only plain-text environment variable (it is not the plaintext password). Keep `ADMIN_SESSION_SECRET` encrypted as a Cloudflare secret. Never paste the plaintext password or hash into source files, pull-request comments, logs, or browser-visible configuration.

Verify in Preview:
1. `POST /api/admin/login` with the configured credentials returns HTTP 200 and sets `webdev_app_session`.
2. `GET /api/admin/me` with that cookie returns `authenticated: true`.
3. A protected route loads without redirect.
4. Backend tRPC requests using the same-origin session are authenticated.
5. Logout clears the cookie; `/api/admin/me` returns HTTP 401 and protected routes redirect to `/login`.

## Deployment scope

The `feat/admin-login-gate` branch is a Preview branch. Production deployments remain disabled. This change does not merge the branch or deploy Production.
