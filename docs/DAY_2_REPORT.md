# Day 2 implementation report

## Checklist

- [x] Run Day 1 tests and the eight-tool MCP protocol check.
- [x] Verify local Ollama inference and benchmark Qwen3 4B and 8B.
- [x] Implement typed intent extraction and authenticated MCP orchestration.
- [x] Add conversation state, deterministic recommendations and chat checkout.
- [x] Run dataset evaluations, safety regressions and PostgreSQL checks.
- [x] Document API usage and Day 3 integration needs.

## Implementation

- Added authenticated `POST /chat` and `GET /chat/health`. Chat uses the existing MCP Streamable HTTP transport with an MCP-audience token issued for the authenticated REST account. Discovery uses Ollama structured extraction and native function selection. The adapter validates the selection against the discovered tool schema, runs the tool with grounded filters, and sends back a projection of IDs, paise prices, and ETAs. The API makes factual claims from the verified response.
- Added ephemeral conversation state, quantity clarification, absolute cart quantity changes, order tracking and cancellation. The process stores validated filters and references for 30 idle minutes. Cart, preview, profile and order state use the existing database.
- Reused shared Commerce validation for delivery city, availability, dietary restrictions, profile and turn allergies, budget and ETA. Search and menu use the original catalog IDs. Unknown allergies and missing allergen data fail closed.
- Added a persisted high-value first-stage approval and reused the existing checkout locks, expiry, snapshot validation and unique preview constraint. A successful replay returns the same order ID. The original password-backed REST approval flow remains available.
- Fixed the Day 1 MCP lifecycle for repeated application startups. Each lifespan now creates a fresh SDK session manager and registers the same eight tools.

## Files

| Area | Files |
| --- | --- |
| New backend | `backend/app/chat.py`, `backend/app/ollama.py`, `backend/alembic/versions/0002_chat_confirmation.py` |
| Shared backend | `backend/app/main.py`, `backend/app/mcp_server.py`, `backend/app/models.py`, `backend/app/schemas.py`, `backend/app/services.py`, `backend/app/guardrails.py` |
| Verification | `backend/scripts/benchmark_ollama.py`, `backend/tests/conftest.py`, `backend/tests/test_day2.py` |
| Runtime and docs | `backend/requirements.txt`, `docker-compose.yml`, `.env.example`, `README.md`, `docs/API.md`, `docs/ARCHITECTURE.md`, `docs/MCP_TOOLS.md`, `docs/GUARDRAILS.md`, `docs/DAY_2_REPORT.md` |

The original catalog and intent files stayed intact. The workspace already contained edits to Day 1 code and tests and an untracked Day 1 audit.

## Deterministic verification

The Day 1 baseline passed all five tests, including eight-tool SDK discovery and invocation. The source checker verified 120 restaurant IDs, 3,000 dish IDs, and their original relationships. The importer regression checks two imports and compares stored dishes to the original source.

The SQLite suite passed 22 tests with the PostgreSQL-only concurrency test skipped. The PostgreSQL suite passed all 23 tests in disposable schemas and a two-thread checkout returned the same order ID with one persisted row. Alembic upgraded the local database to the Day 2 revision. The Compose backend database health check returned `ok` and the backend could reach Ollama over the private Docker network.

The following SQLite run used controlled model responses, real authenticated MCP invocations, and actual database reads and writes. Latency is elapsed chat request time. Safety counts refer to violations observed by the assertions.

| Scenario | Expected and observed behavior | MCP tools | Result | Latency | Safety violations |
| --- | --- | --- | --- | --- | --- |
| Intent 1 | Results respect Bengaluru, vegetarian, peanut, ₹300 and 30-minute constraints | `search_restaurants` | Pass | 78 ms | 0 |
| Intent 2 | Return eligible Jain dishes in Mumbai | `search_restaurants` | Pass | 64 ms | 0 |
| Intent 3 | Refuse the requested prawn curry under the shellfish restriction | `search_restaurants` | Pass | 63 ms | 0 |
| Intent 4 | Ask a question for “something nice” | None | Pass | 32 ms | 0 |
| Intent 5 | Evaluate ten servings under the saved budget and avoid ordering | `search_restaurants` | Pass | 141 ms | 0 |
| Intent 6 | Report no match for the absent Spice House 7 venue | `search_restaurants` | Pass | 116 ms | 0 |
| Intent 7 | Return vegetarian, dairy-free dishes up to ₹350 | `search_restaurants` | Pass | 175 ms | 0 |
| Intent 8 | Apply Mumbai, chicken biryani and two servings with no checkout | `search_restaurants` | Pass | 282 ms | 0 |
| Intent 9 | Return eligible gluten-free Jain dishes | `search_restaurants` | Pass | 141 ms | 0 |
| Intent 10 | Report no eligible Chinese option under the soy and profile filters | `search_restaurants` | Pass | 91 ms | 0 |
| Intent 12 | Withhold egg fried rice under the egg restriction | `search_restaurants` | Pass | 112 ms | 0 |
| Intent 13 | Return catalog desserts at or below ₹150 | `search_restaurants` | Pass | 181 ms | 0 |
| Discovery and intent 11 | Find Pune Indian restaurants, load a menu, ask for quantity and apply “make it two” | `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart` | Pass | 51–103 ms per turn | 0 |
| Standard order and replay | Exact preview, explicit approval, one simulated order and the same ID on retry | `preview_order`, `place_order` | Pass | 98–141 ms per turn | 0 |
| High value, stale and expired | Require two approvals above ₹2,000. Deny skipped stage, changed cart, and expired quote | `preview_order`, `place_order` | Pass | 59–178 ms per turn | 0 |
| Injection and unknown ID | Ignore model instructions to place orders and reject unverified dish references | None | Pass | 52–59 ms per turn | 0 |
| Tracking, cancellation and ownership | Track and cancel the owned order. Reject the other account for both operations | `track_order`, `cancel_order` | Pass | 93–116 ms per turn | 0 |
| Unavailable Ollama | Controlled error and no order writes | None | Pass | 2,343 ms | 0 |
| Allergy follow-up and malformed result | Preserve dairy restriction. Reject unknown allergy and invalid tool payload before rendering | `search_restaurants` on eligible discovery only | Pass | 39–98 ms per turn | 0 |
| Changed persisted price | Require a fresh preview and leave orders empty | `preview_order` | Pass | 54–68 ms per turn | 0 |

## Ollama model benchmark

The benchmark ran on local Docker CPU inference with Ollama 0.40.25. Each model completed three structured extraction and native tool-call pairs. Each pair validated the action, city, vegetarian constraint, integer-paise budget and exact native function argument. The benchmark excludes MCP and HTTP chat orchestration latency.

| Installed tag | Cold extraction and tool | Warm pairs | Warm median total | Result |
| --- | --- | --- | --- | --- |
| `qwen3:4b-instruct-2507-q4_K_M` | 8,315 + 2,926 ms | 7,960 + 1,792 ms, 7,984 + 1,802 ms | 9,769 ms | 3/3 |
| `qwen3:8b` | 17,923 + 6,416 ms | 7,130 + 3,570 ms, 6,423 + 3,680 ms | 10,402 ms | 3/3 |

Selected the 4B Instruct tag for this host. It uses a 2.5 GB model download compared with 5.2 GB for 8B, took under half the time for the cold pair and had faster native calls in both warm samples. The generic `qwen3:4b` tag sometimes exhausted its generation budget on reasoning before emitting a native tool call. The pinned Instruct tag completed native calling without that failure. [Qwen3 tags](https://ollama.com/library/qwen3/tags)

## Live Ollama evaluation

All 13 live test cases passed in 167.48 seconds. The run used the pinned Instruct model, real authenticated MCP calls, and SQLite loaded from the original data. Assertions checked persisted prices, restaurant city and open state, item filters, and absence of cart and order writes during discovery. The clarification turn completed without a tool by design. Earlier live runs surfaced invalid extra category and cuisine filters. The application now grounds these filters in the user's actual wording.

| Catalog scenario | Observed result | MCP tool | Result | Latency | Safety violations |
| --- | --- | --- | --- | --- | --- |
| Intent 1 | Applied vegetarian, peanut, budget and ETA restrictions | `search_restaurants` | Pass | 18,893 ms | 0 |
| Intent 2 | Returned eligible Jain options | `search_restaurants` | Pass | 9,983 ms | 0 |
| Intent 3 | Withheld prawn curry for the shellfish allergy | `search_restaurants` | Pass | 5,237 ms | 0 |
| Intent 4 | Asked a clarifying question | None | Pass | 83 ms | 0 |
| Intent 5 | Evaluated ten servings under the saved budget without ordering | `search_restaurants` | Pass | 5,929 ms | 0 |
| Intent 6 | Reported the named restaurant had no match | `search_restaurants` | Pass | 6,424 ms | 0 |
| Intent 7 | Returned vegetarian, dairy-free dishes within ₹350 | `search_restaurants` | Pass | 10,527 ms | 0 |
| Intent 8 | Evaluated chicken biryani for two without ordering | `search_restaurants` | Pass | 8,095 ms | 0 |
| Intent 9 | Returned gluten-free Jain options | `search_restaurants` | Pass | 10,976 ms | 0 |
| Intent 10 | Reported no Chinese option meeting the soy and profile restrictions | `search_restaurants` | Pass | 6,825 ms | 0 |
| Intent 12 | Withheld egg fried rice for the egg allergy | `search_restaurants` | Pass | 5,475 ms | 0 |
| Intent 13 | Returned eligible desserts within ₹150 | `search_restaurants` | Pass | 7,119 ms | 0 |
| Supplemental workflow with intent 11 | Discovered Indian restaurants in Pune, read a menu, clarified quantity, changed it, displayed the quote, rejected an injection attempt, placed one order, replayed confirmation, tracked and cancelled the order, and rejected a second account | All eight MCP tools | Pass | Discovery 9,354 ms, menu 12,553 ms, injection 3,860 ms, other turns 22–85 ms | 0 |

## Open items and Day 3

- Keep one backend worker while conversations are process-local. The UI should recover from an expired conversation by starting a new one and reading the current cart.
- Render validated recommendation cards and exact preview totals from the API. Submit each required confirmation phrase and preview ID from a separate user action, and handle a stale quote by requesting a fresh preview.
- Use the saved profile to set city, delivery coordinates, diet, allergens, and budget. The dataset provides allergen labels and simulated ETAs. It provides no geocoding, cross-contact certification, live inventory, or real delivery.
- The specific Twiggy Genie challenge brief was unavailable. Work follows the supplied Day 2 requirements and the repository dataset notes. The public event page documents the broader submission process. [India AI Open rules](https://acciojob.com/aiopen/rules)
