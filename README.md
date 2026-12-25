# Twiggy Genie

## Project overview

Twiggy Genie is a food discovery and simulated ordering assistant built for the India AI Open Twiggy Commerce challenge. It combines a Next.js chat interface, a FastAPI commerce API, an authenticated Streamable HTTP MCP server, PostgreSQL persistence, and Cloudflare Workers AI. Catalog records and commerce rules remain authoritative; the model helps interpret conversational requests.

## Implemented features

- Account registration, sign-in, profile and food preferences.
- Restaurant and dish discovery across the supplied catalog, with dietary, location and budget filters.
- Conversational recommendations, dish comparison, meal planning and follow-up suggestions.
- Persistent per-user cart, quote preview, explicit checkout confirmation, order history, tracking and cancellation.
- Eight authenticated MCP tools sharing the same commerce services and guardrails as REST.
- Cloudflare Workers AI provider support, with Groq and local Ollama as selectable alternatives.

## Feature status

| Area | Status | Evidence / limitation |
| --- | --- | --- |
| Auth, profile and account isolation | Implemented; local tests pass | Production identity flow is not deployed or verified. |
| Catalog discovery and commerce lifecycle | Implemented; deterministic local tests pass | Ordering is simulated; no restaurant fulfillment integration. |
| MCP endpoint and eight tools | Implemented; protocol tests pass | Production host/origin allowlists still need deployment values. |
| Conversational Genie | Implemented; historical model evaluations below | Current GLM model has not had a live smoke test or full evaluation recorded. |
| Dataset | Source files verified: 120 restaurants and 3,000 dishes | Production database import is pending. |
| Production deployment | Configuration documented below | Vercel, Render and Supabase deployment and incognito verification are pending. |

## Local setup

Requirements: Docker Compose, Python 3.12 for host-side checks, and Node.js 20.9+ for a host-side frontend.

1. Copy `.env.example` to `.env` and create a unique `POSTGRES_PASSWORD` and `JWT_SECRET` (at least 32 random bytes). Do not commit `.env`.
2. Set Cloudflare values as described in [Inference configuration](#inference-configuration). Credentials belong only in the ignored root `.env` or a private process environment.
3. Initialize the database and original catalog data, then start the app:

```powershell
docker compose up -d --wait db
docker compose build backend
docker compose run --rm backend alembic upgrade head
docker compose run --rm backend python -m scripts.import_data /data
docker compose up -d --build --wait
```

Open the app at `http://localhost:3000`, the REST docs at `http://localhost:8000/docs`, or authenticated MCP at `http://localhost:8000/mcp`. The importer reads the root `data/` directory mounted read-only at `/data`. Run the import once per fresh database.

For host-side tests, install `backend/requirements-dev.txt` in a virtual environment, run `backend/scripts/check_sources.py`, then run `pytest -q` from `backend/`. Frontend checks from `frontend/` are `npm run lint`, `npm run typecheck`, and `npm run build`.

## Environment configuration

`.env.example` lists local Compose settings and safe empty secret placeholders. Compose passes provider credentials only to the backend. Set these values for Cloudflare:

| Variable | Local default / example | Purpose |
| --- | --- | --- |
| `MODEL_PROVIDER` | `cloudflare` | Selects the inference adapter. |
| `CLOUDFLARE_MODEL` | `@cf/zai-org/glm-4.7-flash` | Currently selected Workers AI model. |
| `CLOUDFLARE_ACCOUNT_ID` | Empty placeholder | Cloudflare account identifier; backend only. |
| `CLOUDFLARE_API_TOKEN` | Empty placeholder | Workers AI API token; backend only. |
| `POSTGRES_PASSWORD` | Empty placeholder | Local Compose PostgreSQL password. |
| `JWT_SECRET` | Empty placeholder | Token signing secret; generate a unique value of at least 32 bytes. |
| `MCP_ALLOWED_HOSTS` | Localhost patterns | Host header allowlist for MCP; set the exact production backend host. |
| `MCP_ALLOWED_ORIGINS` | Localhost patterns | Browser origins allowed by MCP; set only required production origins. |

Alternative providers: set `MODEL_PROVIDER=groq` and `GROQ_API_KEY` (optionally `GROQ_MODEL`), or `MODEL_PROVIDER=ollama` and `OLLAMA_BASE_URL` / `OLLAMA_MODEL`. Cloudflare remains the selected default. No provider credentials should be placed in frontend variables, `NEXT_PUBLIC_*`, images, logs, or Git.

## Demo account and reviewer login

There is no seeded shared demo login in this repository. For an isolated demo, deploy or run a dedicated staging database, open the registration page, and register a separate reviewer account using an email address and password supplied by the reviewer or submission owner. Sign in with those same credentials. Do not reuse a personal or production account, commit credentials, or publish credentials in this README. Each reviewer account has its own profile, cart, previews and orders.

## AI usage log and evaluation evidence

The current configured provider/model is Cloudflare Workers AI `@cf/zai-org/glm-4.7-flash` (confirmed by local configuration and the prior deployment audit). **No live inference usage or evaluation result for GLM-4.7-flash is recorded here.** The following results are historical and identify the actual tested models:

| Date/report | Model tested | Actual result |
| --- | --- | --- |
| Groq migration evaluation, [report](docs/GROQ_MIGRATION_REPORT.md) | Groq `openai/gpt-oss-20b` | 40 intents executed, 37 passed (92.5%); 48 chat turns, 35 model attempts; 27,163 input and 4,809 output tokens; mean 612.9 ms, median 674 ms, p95 814 ms. Separate multi-turn run: 55/55, 11 inference requests, 10,392 tokens. Historical provider results, not current GLM quality or latency. |
| Cloudflare targeted smoke, [report](docs/CLOUDFLARE_MIGRATION_REPORT.md) | Cloudflare `@cf/openai/gpt-oss-20b` | Structured extraction, function calling, greeting and app-level search passed in that smoke. App search measured 2,422 ms and 864 input / 512 output tokens. This was before the current GLM configuration; it is not GLM evidence. |
| Current Cloudflare GLM | Cloudflare `@cf/zai-org/glm-4.7-flash` | Selected in the local environment and Compose default. Live smoke and full evaluation: **not run / unverified**. |

No live inference was made as part of the documentation/configuration fixes. See the reports above for the test boundaries and limitations. Historical evaluation artifacts may describe earlier source revisions and must not be used as a current-model score.

## REST and MCP interfaces

The MCP endpoint is `POST /mcp` using Streamable HTTP and an MCP-audience bearer token returned by login. Tool schemas and contracts are maintained in [docs/MCP_TOOLS.md](docs/MCP_TOOLS.md). All eight tools are:

| Tool | Purpose |
| --- | --- |
| `search_restaurants` | Find restaurants and eligible dishes by city, cuisine, diet, budget and availability. |
| `get_menu` | Read a restaurant menu with optional catalog filters. |
| `add_to_cart` | Add or set a dish quantity, subject to catalog and guardrail validation. |
| `view_cart` | Read the authenticated user's cart. |
| `preview_order` | Create an expiring quote from the current cart and constraints. |
| `place_order` | Place an order from a valid, explicitly confirmed preview. |
| `track_order` | Read status for an order owned by the authenticated user. |
| `cancel_order` | Cancel an eligible order owned by the authenticated user. |

REST endpoints include `/health`, `/auth/register`, `/auth/login`, `/profile`, `/restaurants/search`, `/restaurants/{restaurant_id}/menu`, `/cart`, `/cart/items`, `/order-previews`, `/orders`, and order tracking/cancellation routes. The chat surface uses `/chat` and `/chat/health`. See [docs/API.md](docs/API.md) for exact methods, paths and request contracts. Existing paths and MCP names are part of the interface and should remain stable.

## Deployment

Production topology and request/security flows are in [ARCHITECTURE.md](ARCHITECTURE.md). Use Vercel for the Next.js frontend, Render for the FastAPI/MCP container, Supabase PostgreSQL for persistence, and Cloudflare Workers AI for inference. No deployment has been performed.

1. Provision Vercel, Render and Supabase projects; keep billing settings within the selected free allocations.
2. Set Vercel `TWIGGY_API_URL` to the Render HTTPS backend base URL.
3. Set Render `PORT=8000` (the container command listens on 8000), `DATABASE_URL`, `JWT_SECRET`, Cloudflare variables, `MCP_ALLOWED_HOSTS` and `MCP_ALLOWED_ORIGINS`. Set exact hostnames; do not use broad wildcards in production.
4. From a trusted checkout/one-off migration environment with the `data/` directory, run `alembic upgrade head`, then `python -m scripts.import_data <path-to-data>` against the production Supabase URL. The backend image does not include `data/`; startup does not automatically migrate or import.
5. Verify HTTPS, login cookies, health, registration, isolated-user access, catalog import, commerce and authenticated MCP from a clean/incognito session. Keep the public live link and incognito verification **PENDING** until completed.

Production variable names and provider setup are listed in [docs/PRE_DEPLOYMENT_FIXES_REPORT.md](docs/PRE_DEPLOYMENT_FIXES_REPORT.md). Supabase direct connectivity may require IPv6; use and validate its session-mode pooler when the Render network cannot reach the direct endpoint. Apply schema migrations before starting traffic and do not run the dataset import on every deploy.

## Known limitations

- The participant-specific competition brief was not present in the checkout, so exact brief compliance is unverified.
- The current GLM configuration has no live inference test or full evaluation result. `/chat/health` reports local configuration only, not upstream availability or quota.
- Cloudflare remaining free Neurons and billing state were not verified. No paid billing was enabled as part of this work.
- Conversation state is in memory for a bounded idle window; run a single backend worker until state is shared across workers.
- Fees and delivery timing are simulated. There is no restaurant fulfillment or stock integration.
- Production database migration/import, deployment, public repository visibility and incognito verification remain pending.

## Documentation

- [Architecture](ARCHITECTURE.md) · [REST API](docs/API.md) · [MCP tools](docs/MCP_TOOLS.md) · [Guardrails](docs/GUARDRAILS.md)
- [Pre-deployment audit](docs/PRE_DEPLOYMENT_REPORT.md) · [Cleanup report](docs/PRE_DEPLOYMENT_CLEANUP_REPORT.md) · [Fixes report](docs/PRE_DEPLOYMENT_FIXES_REPORT.md)
