# Pre-deployment fixes report

**Scope:** documentation and deployment configuration only. No application/backend behavior was changed, no service was deployed, no repository was published, no paid billing was enabled, and no live inference request was made.

## Blockers resolved

- Synced `.env.example` and the Docker Compose Cloudflare default to the locally selected `@cf/zai-org/glm-4.7-flash` model. Cloudflare remains selected; Groq and Ollama alternatives remain configurable.
- Added `MCP_ALLOWED_ORIGINS` to the Compose backend environment alongside its local safe default, so the existing MCP origin configuration is controllable in deployment.
- Replaced the incomplete README with setup, environment, isolated demo-account, feature status, actual historical AI usage, evaluation model attribution, MCP tool inventory, deployment and limitation sections.
- Added root `ARCHITECTURE.md` with Mermaid system and entity diagrams, request flow, auth/isolation/guardrail details, trade-offs and production topology. `docs/ARCHITECTURE.md` now links to the root source instead of duplicating it.
- Marked the Cloudflare migration report as historical GPT-OSS evidence; it no longer implies its results apply to current GLM.
- Recorded remaining external blockers and exact deployment actions here.

## Files changed

- `README.md`
- `.env.example`
- `docker-compose.yml`
- `ARCHITECTURE.md` (added)
- `docs/ARCHITECTURE.md`
- `docs/CLOUDFLARE_MIGRATION_REPORT.md`
- `docs/PRE_DEPLOYMENT_FIXES_REPORT.md` (this report)

## Verification

| Check | Result |
| --- | --- |
| Previous cleanup evidence | **PASS (reused):** 42/42 targeted backend tests, frontend lint and TypeScript checks passed in the cleanup report. |
| Previous build evidence | **PASS (reused):** frontend production build and backend Docker image build passed in the pre-deployment audit. |
| Current Compose config parse | **PASS:** `docker compose config -q` completed successfully. Docker emitted an access warning while reading the user's global Docker config, but validated the Compose project. |
| Current documentation/config diff whitespace check | **PASS:** `git diff --check` completed with no whitespace errors. Git emitted normal LF-to-CRLF working-copy notices. |
| Required README sections and architecture diagrams | **PASS:** all 10 targeted README section markers and system, ER and request-flow Mermaid diagrams are present. |
| Model, diagrams and tool inventory | **PASS:** `.env.example` and Compose both select GLM-4.7-flash; root architecture has both Mermaid diagrams; inventory contains all eight MCP tools. |
| Tracked secret-pattern scan | **PASS (limited):** zero matches for common API token and provider-key patterns in tracked worktree files. Prior audit also recorded zero common-pattern matches in current tracked files and Git history. This is not a provider secret scanner or proof that no unknown credential format exists. |
| Current model live smoke | **NOT RUN**; zero live inference calls. GLM response behavior remains unverified. |
| Official challenge brief | **UNVERIFIED**; participant-specific brief is absent from this checkout. |
| Production deployment/database import/incognito check | **PENDING**; no deployment was performed. |
| Public repository visibility | **PENDING**; not changed or published. |

The README's evaluation table attributes the 40-intent and multi-turn evaluation to Groq `openai/gpt-oss-20b`, and the targeted Cloudflare smoke to Cloudflare `@cf/openai/gpt-oss-20b`. Neither is GLM evaluation evidence. See the linked original reports for their exact scope and historical caveats.

## Remaining blockers

- **P0:** Obtain the participant-specific competition brief and compare exact mandatory requirements before submission.
- **P0:** Deploy and perform clean/incognito verification; public URL and incognito check remain **PENDING**.
- **P1:** Provision Vercel, Render and Supabase; migrate schema, import the original dataset once, confirm counts/relationships, and verify PostgreSQL behavior.
- **P1:** Confirm repository visibility with its owner. The prior audit found a genuine history across only three commit dates; this work did not alter history and cannot satisfy a five-day requirement retroactively.
- **P1:** Confirm Cloudflare account access, current free allocation and inference availability in the dashboard. No billing was enabled; current GLM quality and latency are unmeasured.
- **P2:** Verify production browser/MCP origins, HTTPS cookie behavior and external MCP host restrictions after deployment.
- **P2:** Current desktop/mobile UI review and full current-model evaluation remain unverified; neither was repeated for this docs/config task.

## Required production environment variables

| Service | Variables |
| --- | --- |
| Vercel frontend | `TWIGGY_API_URL` = Render backend HTTPS base URL; server-side only. |
| Render backend | `DATABASE_URL`, `JWT_SECRET` (unique, at least 32 bytes), `MODEL_PROVIDER=cloudflare`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_MODEL=@cf/zai-org/glm-4.7-flash`, `PORT=8000`, `MCP_ALLOWED_HOSTS`, `MCP_ALLOWED_ORIGINS`. |
| Optional inference alternatives | `MODEL_PROVIDER=groq` with `GROQ_API_KEY` and optional `GROQ_MODEL`; or `MODEL_PROVIDER=ollama` with `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `OLLAMA_TIMEOUT_SECONDS`, `OLLAMA_MAX_TOOL_ITERATIONS`. Not needed for Cloudflare deployment. |
| One-time local Compose bootstrap | `POSTGRES_PASSWORD`, `JWT_SECRET`; Cloudflare account ID/token/model and MCP values as above. |

Use a TLS-required PostgreSQL connection URL. Do not put secrets in `NEXT_PUBLIC_*`, frontend code, source, reports or logs. Production MCP host/origin entries must be exact, owned deployment hostnames/origins. Render must use `PORT=8000`, matching the backend container command. Schema and import are manual pre-traffic steps: from a trusted checkout with source data, apply `alembic upgrade head`, then run `python -m scripts.import_data <path-to-data>` once.

## Exact next deployment actions

1. Obtain the final participant brief and record a requirement-by-requirement compliance review.
2. Confirm GitHub visibility and disclose the existing genuine commit dates; do not edit history to simulate additional days.
3. Provision Supabase PostgreSQL, Vercel and Render without enabling Cloudflare paid billing. Generate unique production JWT/database credentials privately.
4. Configure the variables above, exact Render MCP host and required browser origins, and Vercel's backend URL.
5. From a trusted one-off migration environment, apply Alembic head and import the catalog once. Verify 120 restaurants, 3,000 dishes and relationships in PostgreSQL.
6. Deploy, then verify health, registration/login, user isolation, search, cart, preview, explicit confirmation guardrails and authenticated MCP in clean/incognito sessions. Keep live-link and incognito checklist entries **PENDING** until these checks pass.
7. If quota is available, run no more than two small GLM live smoke tests and record actual model, latency and token usage. Do not reuse historical GPT-OSS measurements as GLM results.

**Verdict: NOT READY TO DEPLOY** until the P0 and infrastructure/data blockers above are resolved. This task prepares the repository for deployment but does not deploy it.
