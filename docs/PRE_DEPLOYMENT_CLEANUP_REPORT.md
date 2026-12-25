# Pre-deployment cleanup

## Files changed

- `README.md` — updated the provider setup to match the Cloudflare Compose default and documented Groq and Ollama as alternatives.
- `dish-comparison.html` — removed an untracked standalone preview. Repository search found no references; the maintained comparison is implemented in `frontend/components/app-shell.tsx`.
- `docs/PRE_DEPLOYMENT_CLEANUP_REPORT.md` — this report.

## Cleanup decisions

- Removed the orphaned comparison preview. No production component, backend code, schema, data, or identifiers were removed.
- No duplicate production logic was safe to consolidate: the checked frontend components and backend services have distinct callers and contracts. No unnecessary LLM call path was removed in this pass.
- No dependencies were removed. Frontend lint and typecheck passed; the package imports in use remain required.
- Existing evaluation scripts, migration reports, MCP contracts, tests, provider settings, and design files were left in place.
- The four README lines were replaced with four updated lines. The standalone preview was not tracked by Git, so Git has no reliable line count for its deletion (it was approximately 50 lines). The cleanup report adds 21 lines. Total cleanup estimate: 25 added and approximately 54 removed, including the untracked preview.

## Checks

- `npm.cmd run lint` — passed.
- `npm.cmd run typecheck` — passed.
- `..\.venv\Scripts\python.exe -m pytest tests/test_conversation.py tests/test_day1.py tests/test_intelligent.py -q` from `backend` — 42 passed in 14.53 seconds. Two dependency deprecation / forward-reference warnings remain.
- `git diff --check` — run after cleanup.
- No backend lint command is configured and Ruff is not installed; no dependency was added for this cleanup.
- No live model requests, full evaluation suite, deployment, or push was performed.

## Preserved and remaining

Authentication and per-user scoping, all eight MCP tools and endpoint contracts, source catalog data, allergy and dietary restrictions, integer-paise pricing, explicit order confirmation, Cloudflare/Groq/Ollama configurations, responsive UI, evaluation scripts, and existing documentation remain unchanged by this cleanup.

No production-code cleanup was justified by the usage checks beyond removing the standalone preview. The full MCP inventory was not rerun; the targeted backend suite covers the existing protocol tests. The challenge brief was not present in the repository, so competition-specific requirements could not be rechecked.
