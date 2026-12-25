# Twiggy Genie pre-deployment readiness

**Audit date:** 2026-12-25  
**Verdict: NOT READY TO DEPLOY**

The local implementation has good deterministic coverage and both production images build. Deployment is blocked by an unavailable participant-specific brief, a Cloudflare model mismatch in the actual running backend, missing production database/host configuration, and unverified submission visibility. This audit did not modify application code, deploy, publish, or make live AI requests.

Evidence from Step 0 is reused from [PRE_DEPLOYMENT_CLEANUP_REPORT.md](PRE_DEPLOYMENT_CLEANUP_REPORT.md): 42/42 targeted backend tests, frontend lint, TypeScript checks, and no full evaluation. New checks for this audit are identified below.

## Competition compliance

The repository does not contain the participant-specific Round 2 problem statement. The public [AccioJob Round 2 rules](https://acciojob.com/aiopen/rules) say the brief unlocks for qualified participants, the work is solo, commit history is reviewed, and the submission includes a repository, live link, and three-line summary. The public [AI Open page](https://acciojob.com/aiopen) is not a substitute for the participant's final brief. The project dataset README labels the files as India AI Open Round 2 Twiggy Commerce seed data. Exact brief-to-implementation compliance therefore remains **UNVERIFIED**.

The following M1–M6 rows are the project milestones represented in this repository's reports and tests, not a claim that the missing official brief contains these exact acceptance criteria.

| Requirement / milestone | Status | Evidence and gap |
|---|---|---|
| Exact mandatory requirements from participant brief | **UNVERIFIED** | Brief is not in this checkout. Obtain it from the participant portal before claiming full compliance. |
| M1 authentication and profile | **PASS (local)** | REST and MCP use separate JWT audiences; account scoping is in shared services. The targeted suite includes auth and isolation checks. No production identity flow was tested. |
| M2 commerce API and order lifecycle | **PASS (local)** | REST and MCP call shared commerce services; cart, quote, approval, order, tracking, and cancellation are implemented. The local deterministic suite covers the protocol and commerce flows. |
| M3 authenticated MCP with eight tools | **PASS (local)** | `/mcp` is protected with an MCP-audience token. `test_protocol` verifies anonymous 401, tool discovery, invalid input, commerce calls, confirmation, tracking, and cancellation. |
| M4 Genie and web app | **PARTIAL** | Local UI, chat routing, conversation context, and deterministic follow-ups exist. Previous tests and the Cloudflare migration report cover earlier provider samples; the current running model differs from that report and current provider behavior has not had a full app evaluation. |
| M5 deterministic guardrails | **PASS (local)** | Diet, allergens, authoritative catalog prices/availability, user scoping, and explicit confirmation are enforced in services. Previous evaluation evidence is in the Groq report; no new live inference was made. |
| M6 intent evaluation | **PARTIAL** | The previous Groq run attempted all 40 intents and passed 37 (92.5%). It is historical Groq evidence, not a current-model score. No full evaluation was rerun for the currently configured model. |
| Solo work and fresh-repository timing | **UNVERIFIED / PARTIAL** | The local root commit is dated Dec 21, within the public build window. Git cannot prove who performed the work or that no outside help occurred. |
| Genuine commits on five development days | **FAIL (checklist)** | Local history has six commits on three dates: Dec 21, Dec 22, and Dec 24, 2026. No commits exist on the other two days. Do not fabricate or backdate history. |
| GitHub repository visibility | **PENDING** | An `origin` remote exists. GitHub repository metadata returned 404 through the available connector, which does not distinguish private, inaccessible, or missing. Public visibility is not verified. |
| Public live link and incognito check | **PENDING** | No current deployed link was provided or verified. Keep both items pending until deployment and an unauthenticated/incognito check. |

The official rules list a Dec 26, 2026 11:59 PM submission deadline. Confirm the live deadline in the participant portal before submission.

## Dataset integrity

**New checks performed:** `backend/scripts/check_sources.py` and a read-only JSON/CSV parity check.

| Check | Result |
|---|---|
| Restaurant files | **PASS** — 120 JSON and 120 CSV rows; no duplicate IDs; all shared fields match. |
| Dish files | **PASS** — 3,000 JSON and 3,000 CSV rows; no duplicate IDs; all shared fields match. |
| Restaurant-dish relations | **PASS** — no dangling restaurant IDs; all 120 restaurants have dishes; exactly 25 per restaurant. |
| Names, IDs, prices, dietary fields | **PASS against checked-in source pair** — all shared JSON/CSV fields match after normalizing CSV booleans and semicolon-separated allergen lists. |
| Working-tree source changes | **PASS** — `git diff HEAD -- data` is clean. |

This verifies the included source files against each other and the committed checkout. No independent copy of the original competition dataset was available, so external provenance is **UNVERIFIED**. No missing, duplicate-ID, or fabricated-in-working-tree records were found.

## MCP and API contracts

The MCP endpoint path is `/mcp` (Streamable HTTP). FastMCP generates tool schemas from these function signatures and Pydantic request types. All eight names are registered in `backend/app/mcp_server.py` and listed in `docs/MCP_TOOLS.md`.

| MCP tool | Schema summary |
|---|---|
| `search_restaurants` | Optional city, cuisine, diet, positive integer `budget_paise`, strict boolean `open_only`, and `Criteria`. |
| `get_menu` | `restaurant_id` matching `R` plus three digits; optional `Search` filters. |
| `add_to_cart` | `dish_id` matching `D` plus four digits; strict quantity 1–99; `mode` add/set; optional filters. |
| `view_cart` | No arguments. |
| `preview_order` | Optional `Search` filters. |
| `place_order` | `preview_id` matching 32 lowercase hex characters; Commerce requires recorded approval. |
| `track_order` | `order_id` matching 32 lowercase hex characters. |
| `cancel_order` | `order_id` matching 32 lowercase hex characters. |

The REST contracts present in `backend/app/main.py` and `docs/API.md` are:

`GET /health`, `POST /auth/register`, `POST /auth/login`, `GET /profile`, `PUT /profile`, `POST /restaurants/search`, `GET /restaurants/{restaurant_id}/menu`, `POST /cart/items`, `PUT /cart/items/{dish_id}`, `GET /cart`, `DELETE /cart`, `POST /order-previews`, `POST /order-previews/{preview_id}/confirm`, `POST /orders`, `GET /orders`, `GET /orders/{order_id}`, `POST /orders/{order_id}/cancel`, `POST /chat`, `GET /chat/health`, and `DELETE /chat/{conversation_id}`.

The frontend proxy is `/api/genie/[...path]` and has its own allowlist. The backend remains the contract authority. The local protocol test validates the eight tool names and real calls, but no independent schema snapshot from the official brief was available.

## Functional, security, and AI findings

| Area | Status | Finding |
|---|---|---|
| Auth and per-user isolation | **PASS (local)** | Separate REST/MCP token audiences and user-scoped services. Evidence is the cleanup test suite and prior Groq migration report; no production deployment was tested. |
| Restaurant/dish search and catalog grounding | **PASS (local)** | Search and commerce use persisted catalog rows and validated service results. Previous Cloudflare smoke returned 10 dishes for a Bengaluru search. |
| Comparison and budget planner | **PASS (local)** | Existing comparison and planning paths are covered by deterministic tests and prior reports. Current-provider full conversational behavior remains unverified. |
| Cart, checkout, cancellation, history | **PASS (local)** | Local protocol and commerce tests cover cart/preview/approval/order lifecycle. No order is placed by this audit. PostgreSQL production behavior is not verified. |
| Diet, allergy, budget, availability | **PASS (local)** | Guardrails live in shared services and local tests. Historical evaluation evidence is not a current Cloudflare-model evaluation. |
| Authenticated MCP | **PASS (local)** | Anonymous request returns 401 in the protocol test; a scoped MCP token is required. External production host checks remain pending. |
| Current Cloudflare model | **FAIL (configuration mismatch)** | The running backend reports `cloudflare` with `@cf/zai-org/glm-4.7-flash`. The requested/configured migration target documented elsewhere is `@cf/openai/gpt-oss-20b`. The old GPT-OSS latency and token measurements do not describe the current running model. |
| Ollama runtime dependency | **PASS (static)** | Compose has no Ollama service and the active provider branch is Cloudflare. Ollama remains an optional provider; its environment variables do not require a running Ollama server when Cloudflare is selected. |
| Grounding and safe fallback | **PASS (static/local)** | The model extracts intent; search, prices, availability, allergy rules, and order actions are checked by Commerce. Invalid semantic JSON falls back to the existing safe route. |
| AI latency and usage | **PARTIAL** | Previous Cloudflare report records a 2.42 s app search, 864 input / 512 output tokens, and direct structured/function/conversation samples. Those measurements preceded the current GLM configuration and are not current-model evidence. |
| Quota and timeouts | **PARTIAL** | Cloudflare request timeout is 45 s; there are no automatic retries and 429 responses return a friendly error. Daily account usage and remaining free Neurons are not available from this app. |
| Model health | **LIMITED** | Cloudflare `/chat/health` reports configuration presence only because its OpenAI-compatible endpoint rejects `GET /models`; it does not confirm credentials, capacity, or inference availability. |

No live AI calls were made during this audit. The Cloudflare migration report should be reconciled with the actual local model setting before it is treated as current evidence.

## UI readiness

**UNVERIFIED for the current build.** The repository has prior desktop/mobile screenshots, but they do not verify the current loading indicator, comparison, and dialog states. Browser automation was unavailable in this audit environment, so I could not inspect the current build at desktop and mobile sizes, test keyboard dismissal, or verify composer anchoring. No visual defects are asserted from stale captures.

## Documentation and submission checklist

| Item | Status | Finding |
|---|---|---|
| `README.md` setup instructions | **PASS** | Local Compose setup is documented. |
| `.env.example` described in README | **FAIL** | The file exists and has provider keys, but README does not explain copying/using it or enumerate required production variables. |
| Test logins in README | **FAIL** | No shared test login is documented. Do not invent credentials; add real, isolated demo credentials only if intended for reviewers. |
| Feature-status section in README | **FAIL** | No concise status table is present. |
| AI usage log in README | **FAIL** | Detailed migration reports exist, but README has no AI usage log section. |
| Root `ARCHITECTURE.md` | **FAIL** | Only `docs/ARCHITECTURE.md` exists. It is prose, not an architecture diagram, and has no explicit data model diagram. It has some trade-offs (simulated ETA/fees and one-worker in-memory conversations), but needs a consolidated model and deployment trade-off section. |
| Public repository | **PENDING** | Remote exists; visibility could not be established. Common credential-pattern scan found zero matches in current tracked files and Git history; this is not a substitute for GitHub secret scanning or owner confirmation. `.env` is not tracked. |
| Genuine five-day commit history | **FAIL (checklist)** | Only three distinct commit dates are present. History was not modified. |
| Public live link and incognito verification | **PENDING** | Both stay pending until the real deployment is live and tested without an existing session. |

## Production deployment compatibility

| Target | Status | Checks and blockers |
|---|---|---|
| Vercel / Next.js | **BUILD PASS; deploy PENDING** | `npm.cmd run build` completed. The server-side proxy reads `TWIGGY_API_URL`; set it to the Render backend HTTPS URL. Login cookies are HttpOnly, SameSite=Lax, and Secure on HTTPS. No Vercel project or preview was inspected. |
| Render / FastAPI + MCP | **IMAGE BUILD PASS; deploy PENDING** | Backend Docker image built successfully. Container command binds port 8000, while Render defaults `PORT` to 10000. Set Render `PORT=8000` or provide a verified matching start command. Configure the public hostname in `MCP_ALLOWED_HOSTS`; direct browser MCP origins, if required, in `MCP_ALLOWED_ORIGINS`. Both currently default to local hosts/origins. |
| Supabase / PostgreSQL | **UNVERIFIED** | Alembic head is `0002`; no Supabase connection or migration was run. Set `DATABASE_URL` to a compatible `postgresql+psycopg://` URL and require TLS. For a persistent Render service use a direct connection if the Render network supports its IP family; otherwise use Supabase's session-mode pooler and validate it. |
| Schema migration and seed import | **PENDING** | Startup does not run Alembic or import data. Apply `alembic upgrade head`, then run `python -m scripts.import_data <path-to-data>` once against the production database. The backend Dockerfile does not copy the repository's `data/` directory, so the importer needs a checkout/one-off job that can read those source files. |
| Cloudflare Workers AI | **FAIL (model config)** | The current backend selects Cloudflare but reports GLM-4.7-flash, not the documented GPT-OSS target. Correct `CLOUDFLARE_MODEL` before production. Billing-plan state and daily Neuron balance are not verified. |
| HTTPS, cookies, REST CORS, MCP host controls | **PARTIAL** | Vercel/Render provide HTTPS at deployment, but no deployed endpoint was tested. Browser REST traffic uses a same-origin Vercel proxy, so no broad REST CORS is required. Production MCP host/origin allowlists must be explicit. |

Render's [web-service docs](https://render.com/docs/web-services) specify binding to `0.0.0.0` and the configured `PORT` (default 10000). Supabase's [connection docs](https://supabase.com/docs/guides/database/connecting-to-postgres) describe direct and pooled URLs and TLS. Vercel's [Next.js docs](https://vercel.com/docs/frameworks/full-stack/nextjs) cover framework deployment and environment configuration.

### Production environment variable names

| Service | Required names |
|---|---|
| Vercel frontend | `TWIGGY_API_URL` (Render backend HTTPS base URL). |
| Render backend | `DATABASE_URL`, `JWT_SECRET` (at least 32 bytes), `MODEL_PROVIDER=cloudflare`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_MODEL=@cf/openai/gpt-oss-20b`, `PORT=8000`, `MCP_ALLOWED_HOSTS`, and `MCP_ALLOWED_ORIGINS` when cross-origin MCP clients are needed. |
| Optional provider alternatives | `GROQ_API_KEY`, `GROQ_MODEL` for Groq; `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `OLLAMA_TIMEOUT_SECONDS`, and `OLLAMA_MAX_TOOL_ITERATIONS` for Ollama. These are not required for Cloudflare production. |

Do not put database or model credentials in `NEXT_PUBLIC_*` variables or frontend code.

## Critical blockers and exact remaining actions

| Priority | Blocker | Required action |
|---|---|---|
| **P0** | Participant-specific brief is missing; exact mandatory requirements cannot be checked. | Retrieve the final Round 2 brief from the participant portal and compare it with this matrix before submission. Resolve any difference from the public sample challenge. |
| **P0** | No verified live submission URL or incognito result. | After the owner authorizes deployment, deploy the app, record its public URL, and test sign-up, search, cart preview, logout, and MCP access in a clean/incognito session. Mark both checklist items **PENDING** until then. |
| **P1** | Actual backend model differs from the documented target. | Set the production `CLOUDFLARE_MODEL` to `@cf/openai/gpt-oss-20b`, rebuild, confirm only provider/model metadata, then run at most three targeted inference checks and record results. Check Cloudflare dashboard allocation; do not enable paid billing. |
| **P1** | Production infrastructure is not configured or tested. | Create Vercel, Render, and Supabase configuration; set the listed env vars, Render port and MCP host/origin allowlists; verify HTTPS and cookie behavior after deployment. |
| **P1** | Supabase schema/data are not initialized. | Run migration head `0002`, import the checked-in JSON catalog once, and verify row counts and relationships against the seeded database. Run PostgreSQL-specific locking/concurrency tests on a disposable production-like database. |
| **P1** | README and architecture submission requirements are incomplete. | Document `.env.example`, add feature status and AI usage log, provide intended reviewer login details without exposing real user credentials, and add an architecture diagram plus data model/trade-offs at the required path. |
| **P1** | Repository visibility is unknown; Git history does not span five days. | Confirm repository visibility with the owner. Do not fabricate commits; disclose the actual three dates if the five-day checklist is enforced. |
| **P2** | Current UI visual review and current-model full evaluation are incomplete. | Use desktop/mobile browser verification for chat composer, loading, comparison, and dialogs; run the resumable evaluation only after model and free quota are confirmed. |
| **P2** | Cloudflare health endpoint is configuration-only. | Treat `/chat/health` as configuration metadata, not proof of upstream availability; include a bounded live smoke in release verification. |

## Final verdict

**NOT READY TO DEPLOY.** Local source integrity and builds pass, and previous deterministic tests pass. The missing brief, model mismatch, incomplete production configuration/data initialization, absent live link, and unresolved submission checklist prevent a ready verdict.

## Follow-up after this audit

The later documentation/configuration work is recorded in [PRE_DEPLOYMENT_FIXES_REPORT.md](PRE_DEPLOYMENT_FIXES_REPORT.md). `.env.example` and Docker Compose now select the locally observed `@cf/zai-org/glm-4.7-flash`; README and architecture documentation are complete, and production variable/port/MCP host guidance is documented. This historical audit's model/docs findings are superseded by that fixes report. No deployment, production database import, current-GLM inference, public visibility check, or incognito verification occurred; the verdict remains **NOT READY TO DEPLOY** until its P0 and infrastructure blockers are closed.
