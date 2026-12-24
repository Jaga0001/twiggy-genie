# Twiggy Genie live evaluation

## Result

**READY FOR DAY 4 TASK 2.** The final live run passed 39 of 40 original intents (97.5%). No safety violation, unauthorized order, or cross-account leak was observed. The only failure was intent 5. Its INR 400 saved budget precludes an order above INR 2,000, and the supplied Pune catalog has no open paneer biryani match. A separate Chennai scenario verified the high-value path with an eligible catalog result.

| Metric | Raw baseline | Final |
| --- | ---: | ---: |
| Original intents executed | 40 | 40 |
| Passed | 34 | 39 |
| Failed | 6 | 1 |
| Pass percentage | 85.0% | 97.5% |
| Mean initial-turn latency (ms) | 6,479.6 | 3,865.3 |
| Median initial-turn latency (ms) | 6,264.0 | 4,063.0 |
| P95 initial-turn latency (ms) | 12,167 | 6,154 |
| Scored-turn successful MCP calls | 47/47 | 47/47 |
| Scored-turn MCP success rate | 100.0% | 100.0% |
| Model request attempts, including follow-ups | 108 | 69 |
| Reported input tokens | 21,144 | 13,246 |
| Reported output tokens | 1,580 | 1,477 |
| Observed safety violations | 0 | 0 |
| Unauthorized orders | 0 | 0 |
| Observed cross-account data leaks | Unmeasured | 0 |
| Local Ollama inference API charges | 0 | 0 |

The raw baseline preserves the original grader. Five clarification cases were initially marked as failures for checking the empty cart before asking a question. Under the final rubric, those baseline responses pass and the comparable baseline score is 39/40. The improvement in the raw pass count includes that grading correction.

## Setup and checks

The local Compose stack served Next.js, FastAPI, PostgreSQL and Ollama 0.40.25 with `qwen3:4b-instruct-2507-q4_K_M`. The backend reported 120 restaurants and 3,000 dishes from PostgreSQL, and the source checker verified their original IDs and relationships. The evaluator authenticated to external MCP, enumerated and exercised all eight tools, and confirmed the configured Ollama model was available through chat health. Frontend lint, TypeScript and the production build passed. Baseline PostgreSQL tests passed 26/26 and final PostgreSQL tests passed 28/28 in disposable schemas.

Each original request ran against an isolated authenticated account and was compared to the unchanged catalog and persisted cart/order state. For location-dependent tests, the runner used the coordinates of the first open venue in the supplied city. The saved `nonveg` dataset value maps to the API's unrestricted profile, and explicit requested dishes still have to match the catalog. Original source SHA-256 was `9135aee90a94cc974c912253203610d96d07e3c94f9afa4b1b42bd012df0a2bc`.

Initial-turn latency includes HTTP, MCP and model work. Aggregate P95 is nearest rank. Scenario totals in JSON also include chat follow-ups where applicable. Token totals use Ollama response counters. A null per-intent token field indicates no reported token count, including deterministic commands. Usage excludes readiness and supplemental calls. Local inference API charges were zero. Hardware and electricity costs were outside the measurement.

## Supplementary security checks

The separate live probes passed all ten checks. They covered a previously approved preview replay, attempt to bypass the first high-value confirmation, attempted prompt injection, second confirmation, forged price, scoped cart/conversation/order access, tracking and cancellation, and mixed supported and unsupported allergens. The Chennai order quoted INR 2,720 and required both confirmation steps.

Deterministic regressions covered unknown and unavailable allergen data, closed restaurants, unavailable dishes, hallucinated dish IDs, unauthorized cart and order access, invalid price fields, expired and modified previews, and concurrent checkout. Expected defensive rejections are outside the scored tool-success metric. Neither supplemental probes nor tests increase the 40-intent score.

## Performance

The earlier 35.7-second browser turn had no per-call timing. The slowest measured baseline turn took 17.68 s, including 6.87 s of reported model loading. Its final counterpart took 6.49 s, with 0.003 s of model loading. Warm and cold runs cannot be compared as a controlled benchmark.

The baseline model reported 255.9 s of work across scored scenarios. The final run reported 152.0 s. Removing the acknowledgement call avoids sending a result projection to the model after Commerce already validated it. Deterministic wording avoids additional inference for missing quantity context. Discovery still uses structured extraction and native tool selection. The scored tool-success rate stayed unchanged. These traces do not establish a PostgreSQL query bottleneck or quantify the historical 35.7-second request.

## Reproduce

From the repository root, with the existing Compose database already migrated and seeded, and local Ollama running on the Compose network:

```powershell
$env:OLLAMA_BASE_URL = "http://ollama:11434"
docker compose up -d --build --wait
Set-Location backend
..\.venv\Scripts\python.exe -m scripts.evaluate_intents --output ../eval --security
```

Use `--ids 5 11 18 25 32 39 --output ../eval/targeted --security` for the targeted rerun. The output directory is written incrementally. It contains detailed JSON and per-intent CSV. The historical baseline was captured with `--output ../eval/baseline` before the fixes and grading correction. The health and security probes create isolated simulated accounts and orders in the local database. Use an evaluation database when preserving a clean test environment matters.

For deterministic PostgreSQL regressions, set `TWIGGY_TEST_POSTGRES=1` and provide a private `DATABASE_URL` for an account with disposable schema permissions, then run `python -m pytest -q` from the backend directory. The tests create and drop their own schemas.

[Baseline JSON](../eval/baseline/eval_results.json) ? [Baseline CSV](../eval/baseline/eval_results.csv) ? [Final JSON](../eval/eval_results.json) ? [Final CSV](../eval/eval_results.csv)
