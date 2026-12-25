# Twiggy Genie

Twiggy Genie is a conversational food discovery and simulated ordering app built for the India Open AI competition. It uses the supplied restaurant catalog, deterministic commerce services and an assistant interface to help people find and compare meals, manage a cart and place a simulated order.

| Service | URL |
| --- | --- |
| Live application | https://twiggy-genie-gold-rho.vercel.app |
| Backend | https://twiggy-genie-k8ek.onrender.com |
| Remote MCP | https://twiggy-genie-k8ek.onrender.com/mcp |

The owner confirms the deployed application is working. Independent runtime, incognito and production database checks have not been completed in this repository review.

## Problem and solution

Food catalogs can be difficult to search when a request combines cuisine, diet, allergies, location and budget. Twiggy Genie provides a chat-based discovery flow over the original 120-restaurant, 3,000-dish dataset. Model output helps interpret requests; persisted catalog data and shared commerce services determine prices, eligibility, cart contents and order state.

## Features and status

| Feature | Implementation status |
| --- | --- |
| Registration, sign-in, profile preferences and account-scoped data | Implemented; local tests have passed. Production identity isolation has not been independently verified. |
| Restaurant and dish search, menus, comparison and budget planning | Implemented against the supplied catalog. |
| Cart, quote preview, explicit confirmation, simulated order, tracking and cancellation | Implemented with deterministic service validation. No real payment or fulfillment. |
| Remote authenticated MCP | Eight tools implemented at `/mcp`; remote deployment connectivity not independently verified. |
| Cloudflare Workers AI | Configured model: `@cf/zai-org/glm-4.7-flash`. No live GLM evaluation is recorded. |
| Catalog source | Source checker previously verified 120 restaurants and 3,000 dishes. Production database counts are unverified. |

## Technology

Next.js and TypeScript frontend; Python, FastAPI and SQLAlchemy backend; PostgreSQL with Alembic migrations; Streamable HTTP MCP; Cloudflare Workers AI. Groq and Ollama remain configurable alternatives. Docker Compose supports local development.

## Local setup

Requirements: Docker Compose, Ollama running on the host, Python 3.12 for host checks, and Node.js 20.9+ for frontend checks.

1. Copy `.env.example` to `.env`. Set a unique `POSTGRES_PASSWORD` and `JWT_SECRET` (at least 32 random bytes). Keep `.env` private.
2. Pull the configured local model with `ollama pull qwen3:4b-instruct-2507-q4_K_M`. Keep Ollama running. The sample uses `MODEL_PROVIDER=ollama` and `OLLAMA_BASE_URL=http://host.docker.internal:11434`; adjust the host URL if your Docker setup uses a different host gateway.
3. From the repository root, initialize and start the local stack. Cloudflare credentials are not needed for local Docker:

```powershell
docker compose up -d --wait db
docker compose build backend
docker compose run --rm backend alembic upgrade head
docker compose run --rm backend python -m scripts.import_data /data
docker compose up -d --build --wait
```

Open `http://localhost:3000`. FastAPI docs are at `http://localhost:8000/docs`; local MCP is `http://localhost:8000/mcp`. The importer reads the root `data/` directory mounted at `/data`. Import once into a fresh database.

For backend checks, install `backend/requirements-dev.txt`, run `backend/scripts/check_sources.py`, then run `pytest -q` from `backend/`. From `frontend/`, run `npm ci`, `npm run lint`, `npm run typecheck` and `npm run build`.

## Environment configuration

`.env.example` selects the local Ollama provider and contains safe placeholders. For local Docker, set only the PostgreSQL password and JWT secret; Ollama runs on the host and needs no API key. Configure these values in the ignored root `.env`:

| Variable | Purpose |
| --- | --- |
| `MODEL_PROVIDER=ollama` | Local Compose provider. |
| `OLLAMA_BASE_URL=http://host.docker.internal:11434` | Ollama host endpoint reachable from the backend container. |
| `OLLAMA_MODEL=qwen3:4b-instruct-2507-q4_K_M` | Model pulled on the host. |
| `POSTGRES_PASSWORD` | Local Compose database password. |
| `JWT_SECRET` | Unique signing secret; never commit or log. |
| `MCP_ALLOWED_HOSTS`, `MCP_ALLOWED_ORIGINS` | Local Compose host/origin allowlists; set exact deployed values in production. |

Cloudflare Workers AI remains the configured production provider. On Render set `MODEL_PROVIDER=cloudflare`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, and `CLOUDFLARE_MODEL=@cf/zai-org/glm-4.7-flash`; these values are backend-only and are not needed by the local Docker setup. Groq is also configurable with `MODEL_PROVIDER=groq` and `GROQ_API_KEY`. Never put provider secrets in frontend variables, `NEXT_PUBLIC_*`, images, logs or Git.

## Database migrations and catalog import

Apply schema migrations and import source data from the repository root as shown in Local setup. `alembic upgrade head` applies the existing migration chain. `python -m scripts.import_data /data` imports the original data files. Do not import user accounts, conversations, carts or orders from a local development database. Preserve the source files and IDs. Production migration and import completion are not verified; Production migration, import and row counts remain unverified. The deployment record confirms no production connection or database writes were attempted.

## Reviewer account

The home screen opens directly to the chat workspace. When signed out, its access dialog provides copy controls and one-click sign-in for the dedicated reviewer account; it can also be closed or used to create a separate account. Treat the reviewer account as shared demo data, not a personal account. Each authenticated account's profile, cart, previews and orders remain user-scoped.

## MCP tools

Connect an MCP client to `https://twiggy-genie-k8ek.onrender.com/mcp` using Streamable HTTP and a bearer token from an authenticated account's `mcp_token`. Anonymous access is not supported. Exact schemas and contract notes are in [docs/MCP_TOOLS.md](docs/MCP_TOOLS.md).

| Tool | Responsibility |
| --- | --- |
| `search_restaurants` | Discover restaurants and eligible dishes. |
| `get_menu` | Read a restaurant's catalog menu. |
| `add_to_cart` | Add or set a dish quantity after validation. |
| `view_cart` | Read the current account's cart. |
| `preview_order` | Calculate an expiring quote. |
| `place_order` | Place an explicitly approved valid preview. |
| `track_order` | Read an owned order and its status. |
| `cancel_order` | Cancel an eligible owned order. |

## Security and commerce guardrails

REST and MCP authenticate at their transports and share commerce services. User data queries are scoped to the authenticated account. Prices are persisted integer paise; availability and relationships come from catalog records. Dietary, allergy, budget and availability checks are deterministic. Unknown allergy data blocks checkout when relevant. Checkout requires explicit confirmation of a valid preview; high-value orders require a second confirmation. Catalog text is treated as untrusted data. A cart can include dishes from multiple restaurants; each item is still validated and delivery estimates are aggregated. The full security and commerce boundaries are documented in [ARCHITECTURE.md](ARCHITECTURE.md).

## Evaluation and AI usage

Historical results are provider- and revision-specific. The best-documented full local run used Ollama `qwen3:4b-instruct-2507-q4_K_M`: 39/40 intents, 47/47 scored tool calls, mean 3,865 ms, median 4,063 ms and p95 6,154 ms. It is not a Cloudflare result. A separate Groq `openai/gpt-oss-20b` run scored 37/40 with 44/44 scenario tool calls, mean 613 ms and 27,163 input / 4,809 output tokens. Cloudflare `@cf/openai/gpt-oss-20b` had a small targeted smoke only. Current Cloudflare GLM-4.7-flash live quality, latency and token usage are unknown. The full historical record and raw artifact links are in [docs/EVALUATION.md](docs/EVALUATION.md).

AI-assisted development was used for code, debugging, documentation and UI refinement. The project owner also used AI assistance to review deployment readiness. No reliable per-task token or cost ledger is present, so none is claimed. Current production inference accounting was not independently inspected.

## Deployment architecture

```mermaid
flowchart LR
  Browser --> Vercel[Next.js on Vercel]
  Vercel -->|TWIGGY_API_URL over HTTPS| Render[FastAPI and MCP on Render]
  Render -->|TLS PostgreSQL| Supabase[(Supabase PostgreSQL)]
  Render -->|server-side API token| CF[Cloudflare Workers AI]
```

Set `TWIGGY_API_URL` on Vercel. On Render configure `DATABASE_URL`, `JWT_SECRET`, `MODEL_PROVIDER=cloudflare`, Cloudflare account/token/model, and exact `MCP_ALLOWED_HOSTS` / `MCP_ALLOWED_ORIGINS`. Use Supabase PostgreSQL with a TLS-required SQLAlchemy-compatible URL; apply Alembic migrations and import the original catalog before traffic. Bind the backend to `0.0.0.0:$PORT` (the current Docker image defaults to port 8000). Keep conversation-serving to a single worker because conversation context is in memory. See [ARCHITECTURE.md](ARCHITECTURE.md) for deployment and request flows.

## Known limitations

- The participant-specific official brief was not present in the checkout; exact compliance is unverified.
- Owner confirms the deployed app works, but this review did not independently verify runtime routes, incognito behavior, authentication isolation or MCP calls.
- Production database migrations/import and exact catalog counts are unverified.
- Current GLM has no recorded live smoke or full evaluation; remaining Cloudflare free quota and billing state are not known here.
- In-memory conversation state is lost on restart and is not shared across workers.
- Delivery, fees and order fulfillment are simulated; no payment, stock or dispatch integration exists.
- A tracked historical SQLite database contains email-shaped personal data. Its exposure and Git history need owner-directed security remediation before public release. No history rewrite was performed.
- No repository license file was found; dataset reuse terms are described only by the supplied materials.

## Release and security status

The deployed app is owner-reported working. Independent live checks, production migrations/import, and exact database counts remain unverified. The configured Cloudflare model has no recorded live evaluation. A tracked historical SQLite file contains email-shaped data, including one non-reserved-domain indicator. Treat it as possible personal data and do not publish the existing Git history until the owner reviews it. No dedicated secret scanner was available; a limited redacted pattern scan found no high-confidence credentials. Git history remains unchanged.

## Documentation

- [Architecture](ARCHITECTURE.md) · [REST API](docs/API.md) · [MCP contracts](docs/MCP_TOOLS.md) · [Evaluation](docs/EVALUATION.md)
- [Dataset documentation](data/README.md) · [Engineering instructions](AGENTS.md)
