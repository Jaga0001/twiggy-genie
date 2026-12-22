# Twiggy Genie Day 1 acceptance audit

**Decision: NO-GO for Day 2.** Local source and isolated rule checks passed. The PostgreSQL, REST, MCP, frontend, and deployment gates require runtime evidence. Audit performed on 2026-12-21.

PASS means the scenario was executed and the expected result was observed. FAIL means execution reproduced a defect. BLOCKED means a stated prerequisite prevented execution. REST and MCP scenario outcomes below describe observed test availability, independent of unit-level outcomes.

## Infrastructure, source integrity, and deployment

| Scenario | Expected result | Actual result and evidence | Status |
| --- | --- | --- | --- |
| Compose configuration | Valid configuration with local environment | `docker compose config -q` exited successfully | PASS |
| Docker API and PostgreSQL startup | Engine reachable and database healthy | `docker version` and `docker compose up -d --wait db` returned permission denied on `docker_engine`; Docker Desktop Linux pipe also denied access | BLOCKED |
| Backend Python syntax | All Python modules compile | `python -m compileall -q backend` exited successfully with Python 3.12 | PASS |
| Dependencies and test runner | Install dependencies and collect tests | pip reported no available FastAPI distribution in the restricted session; `python -m pytest -q` reported `No module named pytest` | BLOCKED |
| Source preservation | All six copied files match originals | `Get-FileHash` SHA-256 matched all six | PASS |
| Source data integrity | 120 restaurants and 3,000 dishes with matching keys and valid relationships | `backend/scripts/check_sources.py` verified counts, uniqueness, cross-format ID parity, and dish parent references | PASS |
| PostgreSQL migration | Upgrade creates the requested tables and constraints | Database startup blocked by Docker access | BLOCKED |
| PostgreSQL import and repeat import | Both runs leave 120 restaurants and 3,000 dishes with original IDs and parent references | Import commands require a running migrated database; persisted counts are unknown | BLOCKED |
| Backend health | Live /health returns 200 with DB and 503 during DB failure | Backend could not start in this session | BLOCKED |
| Frontend install and startup | Next.js builds and returns its home page | npm install failed with EACCES fetching Tailwind PostCSS; build and startup could not run | BLOCKED |
| External HTTPS and authenticated MCP | Public health is reachable, anonymous MCP returns 401, authenticated MCP initializes and invokes a tool | No deployment URL or authenticated free target available. No external request could be directed at this application | BLOCKED |

## Commerce REST API and account integration

Evidence for these rows is the blocked pytest command above and the unavailable local backend. Existing automated scenarios are in [test_day1.py](../backend/tests/test_day1.py).

| Scenario | Expected result | Actual result | Status |
| --- | --- | --- | --- |
| Registration and login | Register and log in; duplicate registration returns 409; invalid password returns 401 | Integration prerequisites unavailable | BLOCKED |
| Token validation and profile | Valid REST JWT reads and updates profile; missing, invalid, expired, or MCP-audience token returns 401 | Integration prerequisites unavailable | BLOCKED |
| search_restaurants | Filter eligible restaurants by city, cuisine, diet, budget, and opening status | Integration prerequisites unavailable | BLOCKED |
| get_menu | Return dishes for an existing restaurant; unknown ID returns 404 | Integration prerequisites unavailable | BLOCKED |
| add_to_cart | Add eligible dish; reject invalid or unsafe add and preserve cart | Integration prerequisites unavailable | BLOCKED |
| view_cart | Return the caller's cart with integer-paise prices and totals | Integration prerequisites unavailable | BLOCKED |
| preview_order | Quote applicable charges and delivery ETA, tie an expiry to the owned cart; reject empty cart | Integration prerequisites unavailable | BLOCKED |
| place_order | Create one order after approval; reject unapproved, stale, expired, or foreign previews | Integration prerequisites unavailable | BLOCKED |
| track_order | Return owned status, history, and ETA; reject foreign order | Integration prerequisites unavailable | BLOCKED |
| cancel_order | Cancel owned Confirmed order; reject cancellation after preparation and foreign ownership | Integration prerequisites unavailable | BLOCKED |
| End-to-end checkout and duplicate/concurrent submission | Cart through delivery or cancellation; repeated and concurrent checkout create one order | Integration and PostgreSQL lock verification unavailable | BLOCKED |
| Restart persistence | Reload order state and catch up transitions with persisted timestamps | Backend and PostgreSQL unavailable | BLOCKED |

## Streamable HTTP MCP

No MCP protocol scenario ran. The SDK and backend runtime are unavailable. The committed protocol test uses the official SDK client against the application's ASGI Streamable HTTP endpoint. Deployed verification also requires a live HTTPS URL.

| Scenario | Expected result | Actual result | Status |
| --- | --- | --- | --- |
| Initialization, discovery and authorization | Exactly eight tools; missing/invalid/wrong-audience bearer token rejected | SDK and runtime unavailable | BLOCKED |
| search_restaurants | Structured result contains eligible restaurants | SDK and runtime unavailable | BLOCKED |
| get_menu | Structured menu for valid restaurant; malformed ID rejected | SDK and runtime unavailable | BLOCKED |
| add_to_cart | Valid add succeeds; closed restaurant and malformed quantities rejected | SDK and runtime unavailable | BLOCKED |
| view_cart | Structured totals and only caller-owned items | SDK and runtime unavailable | BLOCKED |
| preview_order | Structured expiring quote bound to caller | SDK and runtime unavailable | BLOCKED |
| place_order | Reject without REST approval; place after approval; reject foreign or stale preview | SDK and runtime unavailable | BLOCKED |
| track_order | Report status and reject foreign order | SDK and runtime unavailable | BLOCKED |
| cancel_order | Enforce ownership and valid state | SDK and runtime unavailable | BLOCKED |

## Guardrails and defect verification

The isolated cases below used the installed FastAPI/Pydantic environment and direct calls into `app.schemas` and `app.guardrails`. The post-fix run completed 24 assertions.

| Scenario | Expected result | Actual result and evidence | Status |
| --- | --- | --- | --- |
| Vegetarian and Jain rules | Accept eligible Jain dish and reject egg for vegetarian and non-Jain veg for Jain | Direct calls passed all three assertions | PASS |
| Allergen conflict and missing data | Reject case-insensitive conflict and absent source data for declared allergen | Direct calls raised HTTP errors for both cases | PASS |
| Budget boundary | Exact budget accepted; one paise over rejected | Both direct assertions passed | PASS |
| Invalid IDs and quantities | Reject bad restaurant/order IDs and negative, zero, excessive, boolean, or string quantities | Direct schema assertions passed; maximum allowed quantity succeeded | PASS |
| Confirmation coercion, before fix | Reject integer approval and string high-value approval | Direct reproduction accepted both coerced values | FAIL |
| Confirmation coercion, after fix | Require literal true and a strict high-value boolean | Valid approvals passed; integer, string, false, and null cases rejected as applicable | PASS |
| Sensitive validation input, before fix | Keep password input out of client errors | Direct Pydantic reproduction confirmed submitted password was present in error metadata. The original FastAPI route used the default validation formatter | FAIL |
| REST validation response redaction, after fix | HTTP 422 contains safe metadata and excludes password input | Formatter changed; regression added. Full HTTP test blocked by backend dependencies | BLOCKED |
| Protocol quantity coercion, after hardening | Reject string quantities at the SDK boundary | Added strict tool annotation and a protocol regression. SDK execution blocked | BLOCKED |
| Availability, injection content, profile budget, and rollback through REST/MCP | Catalog text cannot change approval or policy; guardrail failures preserve cart | Runtime verification blocked | BLOCKED |
| Cross-user account, cart, order and preview | Reject caller-supplied identities and unauthorized ownership across both interfaces | Runtime verification blocked | BLOCKED |
| High-value checkout, expired and modified preview, cancellation and lifecycle | Extra approval above INR 2,000; expired and stale previews rejected; only valid lifecycle transitions persisted | Schema primitives ran; transactional scenarios blocked | BLOCKED |

## Fixes and remaining gates

- Confirmation accepted values coerced by Pydantic. Ordinary approval now checks the original value is exactly true, and high-value approval uses a strict boolean. Post-fix isolated assertions passed.
- Validation metadata held the original request input. The REST handler now returns only error type, location, and message. The HTTP regression still needs execution.
- The MCP binding previously declared coercible numeric parameters in front of stricter commerce schemas. It now declares a strict positive budget and strict bounded quantity. The protocol regression still needs execution.
- Restore Docker pipe access and dependency installation, run the migration and importer twice against PostgreSQL, execute the integration and protocol tests, and verify lifecycle recovery and duplicate checkout on PostgreSQL. Deployment acceptance also requires an authorized free target or a deployed HTTPS URL.
- The exact official Twiggy challenge brief was unavailable. The audit uses the user-provided Day 1 checklist and original dataset README.
