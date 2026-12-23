# OPECLAX Agentic — OpenAI integration

## Implemented in this phase

- A server-side OpenAI Responses API gateway at `POST /api/agentic/respond`.
- Provider status endpoint at `GET /api/agentic/status`.
- Authentication is required for model requests.
- The provider is opt-in only: `OPENAI_AGENTIC_ENABLED=true` is required.
- The API key is read only from server environment; it is never accepted from the browser.
- Requests use `store: false`, a 12,000-character input limit and a 45-second timeout.
- A Preview integration page is available at `/agents/integrations`.

## Server configuration

Set these values only in the server's secret/environment settings:

- `OPENAI_API_KEY`: secret; never commit or expose it.
- `OPENAI_AGENTIC_MODEL`: model identifier enabled for the API project.
- `OPENAI_AGENTIC_ENABLED`: leave unset or `false` until an operator explicitly approves API usage.

No provider request is made while disabled. Enabling the provider can incur API charges.

## Not yet enabled

The following require a dedicated persistent runtime and/or isolated database and remain disabled:

- Shared D1 persistence for agents, workflows, runs and events.
- MCP Streamable HTTP tool execution.
- Skills loading and execution.
- Human approval queue and scoped tool grants.
- Streaming responses, retries, durable run orchestration and workflow evaluations.
- Production deployment and Private Link networking.

The current Cloudflare account has reached its D1 database quota. Do not repurpose or delete another project's database to bypass this limit. The static Pages artifact also does not run the Express API; the integration endpoints require the authenticated server runtime until a dedicated Pages Worker + D1 deployment is provisioned.

## Acceptance checks

1. `GET /api/agentic/status` returns `enabled: false` without configuration.
2. `POST /api/agentic/respond` returns 401 for anonymous requests.
3. Authenticated requests return 503 while provider is disabled.
4. With explicit server-side configuration, authenticated requests use Responses API and return normalized output and usage metadata.
5. No browser bundle or localStorage contains an API key.
