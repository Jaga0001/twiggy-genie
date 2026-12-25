# Cloudflare Workers AI migration

> Historical targeted smoke report. These measurements tested `@cf/openai/gpt-oss-20b` and do not describe the currently selected `@cf/zai-org/glm-4.7-flash`. No GLM live inference result is recorded. The deployment audit found GLM selected in the local environment; `.env.example` and Compose now use the same model by default. Historical result details below are retained as-is and must not be treated as current-model evidence.

## Implementation

The provider adapter in `backend/app/model.py` now supports Cloudflare Workers AI through its OpenAI-compatible chat completions endpoint. The configured model is `@cf/openai/gpt-oss-20b`; GPT-OSS requests use low reasoning effort and a 512-token minimum completion budget so the model has room to finish structured outputs. `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, and `CLOUDFLARE_MODEL` are passed to the backend container only. The ignored project `.env` selects Cloudflare. Compose defaults to Cloudflare while Groq and Ollama remain selectable with `MODEL_PROVIDER`.

The endpoint does not implement `GET /models`; the adapter reports configuration health without an inference call. That check does not validate credentials or live model availability. Inference errors remain generic and the adapter does not retry requests. Malformed semantic JSON falls back to the existing safe route and deterministic filter validation.

## Targeted live checks

The backend Docker image was rebuilt and reached healthy status. Inside the container, the configured adapter reported provider `cloudflare` and model `@cf/openai/gpt-oss-20b`.

| Check | Result | Observed latency / usage |
|---|---|---|
| Structured extraction | Passed; JSON validated against a schema | 968 ms; 178 input / 104 output tokens |
| Native function calling | Passed; returned `search_restaurants` with parsed arguments | 443 ms |
| Conversational response | Passed; concise nonempty greeting | 403 ms |
| App-level vegetarian under ₹300 search in Bengaluru | Passed; 10 catalog dishes returned through the existing route | 2,422 ms; 864 input / 512 output tokens reported |
| Authenticated catalog, cart, and preview APIs | Passed; 10 results, one item added, one item previewed | No model inference |

One early app response contained invalid semantic JSON and the UI reply was `Invalid semantic intent`. A later live app call returned the expected ten dishes. The deterministic malformed-output fallback was added and has a focused unit test. An initial chat preview request without profile coordinates correctly asked for coordinates; the successful final preview check used a test profile with catalog coordinates. No order was confirmed or placed. This was a small smoke test, not a full conversation, allergen, or MCP suite.

## Free allocation and limitations

Cloudflare documents a 10,000 Neuron per-account daily free allocation, with excess usage failing on the Free plan. This migration did not enable paid billing or configure AI Gateway credits. The application cannot inspect the account billing plan or remaining daily Neurons, so verify current usage in the Cloudflare dashboard before relying on quota availability. The app-level search measurement preceded the final fix that sends Cloudflare's supported `reasoning_effort=low`; it reported 512 output tokens. The final image was rebuilt and provider identity confirmed, but no extra inference call was made afterward, so current token behavior is unmeasured. Keep prompts short and avoid unnecessary live checks.

Workers AI pricing and free allocation: [Cloudflare pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/). Model function calling and reasoning support: [GPT-OSS 20B model page](https://developers.cloudflare.com/workers-ai/models/gpt-oss-20b/). OpenAI-compatible endpoint: [Cloudflare API docs](https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/).
