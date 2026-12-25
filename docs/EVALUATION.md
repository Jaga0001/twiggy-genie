# Evaluation record

Results below are historical measurements from different providers, source revisions and environments. They are not directly comparable and none is a full evaluation of the currently configured Cloudflare GLM-4.7-flash model.

## Full and targeted results

| Test | Model / provider | Observed result | Scope and limit |
| --- | --- | --- | --- |
| Original 40-intent evaluation | Ollama 0.40.25, `qwen3:4b-instruct-2507-q4_K_M` | Final 39/40 (97.5%); 47/47 scored MCP calls; mean 3,865 ms, median 4,063 ms, p95 6,154 ms; 69 model attempts; 13,246 input / 1,477 output tokens; zero observed safety violations, unauthorized orders or cross-account leaks. | Historical local Compose run. A separate ten-check security probe passed. The sole failed intent had no eligible open Pune paneer biryani under saved budget. See `eval/eval_results.*` and `eval/baseline/`. |
| Conversation follow-up | Ollama Qwen3 4B | 55/55 conversational cases; 8 inference requests; separate measured series. | Historical local run; not current provider evidence. |
| V2 conversation run | Ollama; exact model not recorded in report | 39/40 primary intents; 47/47 tool calls; mean 20.39 s, median 11.10 s, p95 53.42 s. Supplemental conversation 22/25; no observed unauthorized order. | Separate historical run; model identity and incomplete conversational coverage limit comparison. |
| Day 2 live cases | Ollama Qwen 4B | 13/13 cases; 167.48 s total. Qwen 4B and Qwen 8B each passed 3/3 structured extraction/tool-call pairs. | Local model checks, not a production run. |
| Groq migration evaluation | Groq `openai/gpt-oss-20b` | 37/40 intents (92.5%); 44/44 scenario tool calls; 35 model attempts across 48 turns; mean 613 ms, median 674 ms, p95 814 ms; 27,163 input / 4,809 output tokens; all eight MCP readiness checks and ten supplemental checks passed. A separate conversational run passed 55/55 with 11 inference requests and 10,392 tokens. | Historical free-tier run. Three intents returned a generic provider failure. Not current Cloudflare evidence. |
| Cloudflare targeted smoke | Cloudflare `@cf/openai/gpt-oss-20b` | Structured extraction, function calling and greeting passed; application-level catalog search returned 10 dishes in 2,422 ms (864 input / 512 output tokens). Catalog, cart and preview checks passed without inference. | Small targeted smoke before GLM selection. No full evaluation; one early malformed semantic response was fixed and a later search succeeded. Not current-model evidence. |
| Current configured model | Cloudflare `@cf/zai-org/glm-4.7-flash` | Selected in configuration. Live inference, token use, latency and full evaluation: **not recorded / unverified**. | Do not attribute earlier provider measurements to GLM. |

The Ollama 40-intent evaluation used PostgreSQL tests (26/26 baseline and 28/28 final) and verified the source catalog IDs and relationships. A later cleanup report records 42/42 backend tests, frontend lint and TypeScript checks passing; these checks were from that cleanup revision. A recent focused cart/text regression run records three tests passing. These counts refer to distinct runs and are not a single current full-suite result.

## Reproduction and evidence

Historical scripts and result artifacts remain in `backend/scripts/` and `eval/`. The original local run was executed with an isolated evaluation account and a local database. Do not run the full live evaluation against production or without checking provider quota. Use a disposable evaluation database. See [the original Ollama evaluation record](../eval/eval_results.json) and [CSV summary](../eval/eval_results.csv) where present; baseline artifacts are under `../eval/baseline/`.

No live AI requests were made during the documentation cleanup. Model latency and token usage for the deployed GLM configuration remain unknown. The app's `/chat/health` reports configured provider/model and does not prove upstream availability or remaining free quota.
