# Day 3 Task 1 verification

Audited the current Twiggy Genie frontend against the Task 1 acceptance criteria. Browser checks ran in headless Microsoft Edge against Next.js dev on `http://127.0.0.1:3010` with the existing local FastAPI, PostgreSQL, and Ollama services. Browser and MCP tests used disposable local accounts and simulated orders.

## Frontend health and backend regression

| Check | Expected | Actual and executed evidence | Status |
| --- | --- | --- | --- |
| Dependencies | All declared dependencies resolve | `npm.cmd ls --depth=0` exited 0 and listed Next.js 16.5.3, React 19.3.1, TypeScript 5.9.3 and the other declared packages. It also listed two extraneous transitive packages. | PASS |
| Dev startup | Next.js starts and the home page loads | `npm.cmd run dev -- --hostname 127.0.0.1 --port 3010` reported Ready. Edge received HTTP 200 for `/`. | PASS |
| Type checking | TypeScript exits 0 | `npm.cmd run typecheck` ran `tsc --noEmit` and exited 0 after the fixes. | PASS |
| Lint | ESLint exits 0 | `npm.cmd run lint` ran `eslint .` and exited 0 after the fixes. | PASS |
| Production build | Next.js compiles, renders the home page, and packages API and icon routes | `npm.cmd run build` exited 0. Output listed static `/` and `/icon.png`, with dynamic `/api/genie/[...path]`. | PASS |
| Compose frontend | Port 3000 serves the fixed build | `docker compose up -d --build --wait frontend` reached healthy. HTTP `GET /` returned 200 and the guest session probe returned false. | PASS |
| Browser console and network | No application exceptions or unexpected failed requests | Final Edge run logged 0 page errors, 0 failed requests and 0 unexpected HTTP errors. The deliberate invalid sign-in produced one expected HTTP 401 and a visible error alert. | PASS |
| FastAPI | Existing backend and database become healthy | `docker compose up -d --wait backend` reported both services healthy. | PASS |
| Backend regression suite | Required Day 1 and Day 2 regressions pass | `..\.venv\Scripts\python.exe -m pytest -q tests/test_day1.py tests/test_day2.py` returned 22 passed, 1 skipped. SQLite skips the PostgreSQL-only locking test by design. | PASS |
| PostgreSQL locking regression | Concurrent checkout yields one order | Ran `pytest -q tests/test_day2.py::test_postgres_duplicate_checkout` in a Compose test container with `TWIGGY_TEST_POSTGRES=1` and a disposable schema. The first attempt needed the dataset mounted at `/work/data` for collection. The corrected run returned 1 passed. | PASS |
| Authenticated MCP | Anonymous connection rejected and authenticated client discovers the tools and executes a call | Live SDK smoke check against `http://localhost:8000/mcp` observed anonymous HTTP 401, authenticated discovery of all eight tools and a successful `view_cart` for a fresh account. The pytest protocol regression also passed. | PASS |
| Local Ollama | Existing implementation responds through authenticated chat | Browser sent a real Pune vegetarian request, received 10 eligible dishes and observed `search_restaurants` in `tools_executed`. The integration path used the existing local model. | PASS |

## Desktop and mobile layouts

The browser audit checked document width against viewport width, workspace bounds, mobile composer clearance above the bottom bar, accessible controls and drawer behavior. Screenshots supplement the geometry checks.

| Viewport | Expected | Actual | Status |
| --- | --- | --- | --- |
| 1920×1080 | Sidebar and branding, central chat and composer, desktop cart and profile controls fit | Workspace navigation and branding rendered. Cart collapsed and reopened. No horizontal overflow. | PASS |
| 1440×900 | Same desktop structure with consistent hierarchy and spacing | Sidebar, chat composer, profile dialog and collapsible cart worked. Screenshot reviewed for spacing, typography, color and clipping. | PASS |
| 1280×720 | Short desktop viewport supports navigation and cart without horizontal scroll | Desktop sidebar remained visible, cart toggled, and header and composer fit within the workspace. No horizontal overflow. | PASS |
| 390×844 | Full-width chat, accessible composer, mobile navigation and cart drawers | Workspace used the screen width. Drawers opened and closed, Escape restored navigation focus, and the composer cleared the bottom bar. Bottom bar targets measured at least 44×44 px. | PASS |
| 360×800 | Same mobile controls remain usable on a narrower screen | Drawer and cart checks repeated. Header and composer fit. No horizontal scrolling or clipped controls in the checked states. | PASS |

## Components and data integrity

| Check | Expected | Actual | Status |
| --- | --- | --- | --- |
| Buttons and input | Hover feedback, visible focus, accessible composer, disabled send when unavailable | Starter button changed background on hover, populated the labelled composer and focused it. Send was disabled for an empty draft and while the request was pending. A keyboard Tab exposed the skip link with visible focus. | PASS |
| Cards and badges | Cards and badges render clearly and use actual data | Isolated Edge render showed the reusable Card and Badge. Live result cards matched dish names and paise values in the backend response. Primary button text contrast measured 4.87:1. | PASS |
| Dialogs and drawers | Accessible names, keyboard dismissal and clear close actions | Profile, navigation, cart, review and orders opened under their expected names. Escape closed the navigation drawer and returned focus to its trigger. Cart close and back-to-cart from review worked. | PASS |
| Skeleton and loading | Reusable skeleton is visible and named. Chat indicates pending work | Isolated Edge render found the labelled skeleton with role `status` and height at least 48 px. In-app chat announced “Genie is working on it…” while waiting. | PASS |
| Empty and error states | Empty cart is meaningful and failures are visible | Fresh accounts showed “Your cart is empty.” Deliberately invalid credentials produced “Invalid credentials” in a `role=alert` region. | PASS |
| Catalog integrity | Guest ideas do not present themselves as orders or verified inventory. Signed-in results come from backend responses | Guest page rendered zero dish or order cards. The API returned 10 vegetarian dishes within ₹350, and the rendered card matched a backend dish. | PASS |
| Approval and transaction status | A preview does not create an order. A confirmed status appears after the explicit approval response | Browser added a dish, increased the quantity, previewed and checked `order: null`, went back to the cart, previewed again, clicked **Confirm order**, and verified the returned simulated order status in Orders. | PASS |
| Client credential and endpoint scan | Browser bundles contain no hardcoded tokens, backend secrets, or private model endpoint | Scanned frontend source, 17 loaded browser JavaScript resources, and production `.next/static` for token signatures, key markers, backend secret names and internal service URLs. No matches. The session cookie was HTTP-only and inaccessible to `document.cookie`. A deliberate cross-origin write received HTTP 403. | PASS |

## Screenshots

- [Desktop at 1440×900](screenshots/day-3-desktop.png)
- [Mobile at 390×844](screenshots/day-3-mobile.png)
- [Mobile order review at 390×844](screenshots/day-3-mobile-review.png)

## Defects fixed and rerun

- Missing favicon. Edge traced a 404 to `/favicon.ico`. Added the application icon. No favicon error appeared on the rerun.
- Guest bootstrap generated protected profile and cart requests before sign-in. Added a same-origin cookie-presence check so guests leave those routes untouched and authenticated sessions continue loading their persisted data. The rerun produced no guest 401s. Protected routes still enforce their existing authentication.
- The hard line break in the welcome heading split the desktop text into unintended short lines. Allowed the heading to wrap naturally and balanced the lines. Rechecked all five viewports.

## Remaining issues and limits

- Pytest emitted two existing dependency warnings. The PostgreSQL-specific regression passed separately.
- Reusable Skeleton was checked in an isolated render. The current chat surface uses an inline loading status.
- Other browsers and real-device testing were outside this Edge audit. No critical failures were observed in the checked flows.

## Files changed during this audit

- `frontend/app/api/genie/[...path]/route.ts`
- `frontend/app/globals.css`
- `frontend/app/icon.png`
- `frontend/components/app-shell.tsx`
- `docs/DAY_3_TASK_1_REPORT.md`
- Three PNG screenshots in `docs/screenshots/`

**Verdict: READY FOR TASK 2**
