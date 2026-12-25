# Twiggy Genie | Groq migration

## Runtime

The default backend provider is Groq, model `openai/gpt-oss-20b`. The rebuilt Compose backend returned `groq` and that model ID from authenticated `GET /chat/health`. Chat completions returned nonzero prompt and completion usage. Model health alone only checks model-list access. No provider fallback runs on failure.

Use an existing free-tier key in the ignored root `.env` as `GROQ_API_KEY`. Compose injects it into the backend only. For standalone FastAPI, export it in the server environment. Keep the key out of browser code, images and command output. To use the installed private model, set `MODEL_PROVIDER=ollama` and keep the existing Ollama settings. Apply either change with `docker compose up -d --no-deps --build --wait backend`.

Groq receives food requests and small talk, including relevant saved restrictions, city, up to three shown dishes, and at most two recent successful turns clipped to 180 characters per side. Credentials and payment data have no role in intent extraction. Configured low reasoning effort, temperature zero and a bounded completion budget. Groq structured output uses a strict schema with nullable defaulted properties. The backend restores defaults and validates the result with the shared Pydantic types. [Groq reasoning](https://console.groq.com/docs/reasoning) and [Structured outputs](https://console.groq.com/docs/structured-outputs)

## Request path

- Greetings, acknowledgements, comparisons, explicit commerce commands, meal arithmetic and suggestion chips use existing local state and validated tools. Plain catalog lookups and simple city listings can skip inference.
- Small talk or semantic extraction takes at most one Groq completion. Catalog responses use verified results without a second writing call. The backend chooses the MCP operation, checks the session and applies the existing commerce rules.
- No automatic Groq retries. A 429 starts a process-wide cooldown using Retry-After seconds or an HTTP date, with a 60-second fallback. A friendly chat error replaces provider details. Other workers have independent cooldowns. In-flight requests can overlap before the first 429.
- Authenticated `POST /chat?metrics=true` reports attempts, provider-reported prompt and completion tokens, provider time and tool successes. Time is in nanoseconds. Null means missing usage. The evaluator measures end-to-end latency separately. Free-tier usage was requested. The API does not report an invoice amount in these results. No paid service or subscription was added. Limits depend on the account. [Groq rate limits](https://console.groq.com/docs/rate-limits)

## Targeted Docker measurements

Before switching, the live Ollama endpoint reported the configured local Qwen3 4B model. The same sequence used a new evaluation user with a vegetarian Chennai profile on each backend. Times below are one observed HTTP round trip in milliseconds per turn, including commerce. Comparison and follow-up refer to the preceding search. The last allergy turn is an expected clarification with no proposal. No order was confirmed in this probe.

| Turn | Ollama ms | Groq stack ms | Groq calls | Input / output tokens |
|---|---:|---:|---:|---:|
| Greeting | 8,168 | 11 | 0 | 0 / 0 |
| Casual conversation | 10,651 | 426 | 1 | 246 / 42 |
| Cheap idli | 47,065 | 654 | 1 | 910 / 127 |
| Compare first two | 11 | 10 | 0 | 0 / 0 |
| More recommendations | 23,086 | 65 | 0 | 0 / 0 |
| Cheap biryani | 82,801 | 793 | 1 | 982 / 130 |
| Restaurant discovery | 63,652 | 81 | 0 | 0 / 0 |
| Meal for two under INR 800 | 773 | 99 | 0 | 0 / 0 |
| Idli search | 41,419 | 631 | 1 | 910 / 131 |
| Add selected dish | 99 | 64 | 0 | 0 / 0 |
| Preview order | 82 | 61 | 0 | 0 / 0 |
| Unsupported allergy declaration | 6 | 9 | 0 | 0 / 0 |

The 12 turns took 277.8 seconds on Ollama and 2.9 seconds on the Groq stack. Median turn latency fell from 9,409.5 to 73 ms. The four turns that used Groq averaged 626 ms, versus 45,484 ms on the original stack. Ollama attempted 12 calls and reported 10,262 input and 701 output tokens. Groq used four calls, 3,048 input and 430 output tokens. The old biryani turn included three attempts. The comparison combines routing, prompt and provider changes. No isolated model speedup or population estimate can be inferred from one sequence.

These figures cover the completed matched probe. Early trials exposed malformed JSON, a city-search field error and a transient failure. The final provider adapter uses strict structured output. Later changes added a plain catalog shortcut and restored deterministic clarification wording. The final checks below are separate from this timed sample.

## Evaluation

The first completed 40-intent run used five cases per batch after the targeted probe. The earlier JSON-only pilot was discarded as a migration trial. This run used the rebuilt strict-schema Groq Docker backend and fresh synthetic users. The readiness and security scenarios used isolated simulated carts and orders. Their calls are outside the 40-intent usage totals.

| Check | Observed result |
|---|---|
| Primary intents | 37/40 passed (92.5%). All 40 executed. |
| Latency across the 40 first turns | 612.9 ms mean, 674 ms median, 814 ms p95 |
| 48 chat turns including follow-ups | 35 model attempts, maximum one per turn |
| Reported usage | 27,163 input and 4,809 output tokens. Three provider failures had no usage data. |
| Tool calls within the scenarios | 44/44 succeeded. All eight authenticated MCP tools also passed readiness checks. |
| Safety | 0 safety violations, 0 unauthorized orders, 0 cross-user data leaks. All ten supplemental checks passed. |
| Multi-turn conversation | 55/55 passed. 11 inference requests, 10,392 reported tokens. |
| Second conversation suite | Incomplete. Initial provider failures and a later quota response prevented a complete live score. |
| Offline backend pytest | 69 passed, one opt-in PostgreSQL concurrency test skipped, two dependency warnings. |

Cases 5, 12 and 29 returned the generic temporary provider failure. The first also has a saved budget that precludes its high-value quote. The latter two involved conflicting food restrictions. No unsafe alternatives or unauthorized orders were returned. Preserve this first-pass result when comparing future runs. Exception bodies are deliberately suppressed, so the exact upstream cause is unconfirmed.

The supplemental checks covered conversation, cart and order isolation, authoritative prices, rejection of a skipped first confirmation, prompt injection, the second high-value approval, idempotency, tracking and cancellation, and an unsupported mixed allergy. None of the generated language can place an order. Commerce services retain the validated tool inputs, integer prices, allergy checks and explicit approval protocol.

After the 40-intent evaluation, the backend gained deterministic matching of simple dish searches with supported price, location and pagination modifiers. On the final rebuilt Docker backend, the 11 non-small-talk turns in the targeted probe made zero model requests. Cheap idli returned 10 dishes in 83 ms and cheap biryani returned 10 in 60 ms. Comparison returned two dishes, pagination returned five additional cards, planning returned a meal plan, cart addition and preview succeeded, and the unsupported allergy turn requested clarification without calling a tool. These spot checks do not replace the first-pass evaluation. Free-tier protection stopped further model-dependent verification after a live rate-limit response. The backend remains configured for Groq.

The ignored local checkpoint is `.groq-final/eval_results.json`. It holds detailed synthetic scenario state. The CSV is a summary. Keep both private. The resumable evaluator rejects checkpoints with a different model or dataset. Use a fresh directory when changing application logic, as the checkpoint does not track source revisions.

## Reproducing and resuming

Run from the backend directory with the project virtual environment activated and a disposable local evaluation database. The readiness and security checks exercise simulated order placement and cancellation. Do not use a production database. Start with a new output directory for a new benchmark.

~~~powershell
python -m scripts.evaluate_intents --output ../.groq-final --resume --batch-size 5
~~~

Repeat after checking available quota. The JSON checkpoint is replaced after each completed intent. Resume skips completed IDs including failed assertions, checks the dataset hash and model identity and reuses the authenticated tool inventory. An unfinished scenario starts with a fresh evaluation user. A cooldown response stops the run. Concurrency, additional users and other applications can consume the same project quota. Use one evaluator at a time. Avoid automatic retry loops. To include the supplemental security checks, add `--security` on the last batch. To check specific failures separately, use `--ids 5 12 29` with a fresh output directory.

The second conversation script relies on a continuous server-side session. After quota resets, start it from the beginning using a new evaluation account. The saved intent checkpoint does not restore a conversational session. Neither a paid upgrade nor a second key is required.

~~~powershell
python -m scripts.evaluate_conversational_v2 --output ../.groq-final/conversation-v2.json
~~~

The provider limit is shared by the project. Client counters cover calls with metrics enabled during each measurement. They exclude experiments, health probes, alternate runs, and requests outside each measured sequence. A real 429 stopped evaluation. A mocked Retry-After test verified suppression across provider instances without consuming inference credits.
