# Day 4 Task 1 — Evaluation and bug fixing

## What changed

- Added a live evaluator that preserves the original 40 intent IDs, requests, profiles and expected outcomes. Each case registers an isolated account, saves the source profile and reproducible delivery coordinates, invokes authenticated chat, and checks returned IDs, price in paise, dietary and allergy labels, city, cuisine, availability, quantity, budget and ETA against the catalog. It reads the persisted cart and order history through authenticated APIs. Confirmation scenarios exercise add and preview follow-ups and stop before consent.
- Added opt-in counters to authenticated chat for model attempts, reported input and output tokens, model and load time, and validated MCP tool successes. The counters contain no prompt text or credentials.
- Removed an Ollama call that only acknowledged a validated tool result. The response already used the MCP result directly. Preserved live structured extraction and validated native MCP selection.
- Made missing-quantity-context clarification specific and deterministic after the read-only cart lookup. A request to change quantity can still use the only persisted cart item when there is one.
- Fixed mixed known and unsupported allergies being reduced to a partial list before validation. Explicit unsupported names now require clarification, including mixed lists where the extractor omits the unknown name. Added deterministic coverage and verified the refusal through the live stack.
- Applied the existing plural normalization to grounded model-extracted biryani names. Empty results for multiple servings now explain when the saved budget applies to the whole quantity.

## Baseline investigation

The raw baseline recorded six failures. Five requests to “make it two” first read the cart and then asked which dish the user meant. The initial grader incorrectly treated the read-only lookup as a failure. The final grader accepts a read-only cart lookup followed by a clarification and still checks for an unchanged cart. The raw baseline files retain the original grading. Applying the final clarification rule to the saved baseline responses yields 39/40.

Intent 5 is a dataset mismatch. It asks for high-value reconfirmation with a ₹400 saved total budget, and it has no open Pune paneer biryani match. The original intent remains a failure. Its targeted rerun preserved the source profile, explained the total budget, and placed no order. A separate Chennai fixture with a suitable catalog dish and no conflicting budget exercised high-value checkout. That fixture is outside the original score.

The workspace contained the original dataset requirements, but the challenge-specific brief was unavailable. The public contest page documents general submission and walkthrough requirements, so this task does not claim verification against private acceptance tests or public hosting requirements. [India AI Open rules](https://acciojob.com/aiopen/rules)

## Artifacts

- [Evaluation report](EVALUATION_REPORT.md)
- [Baseline JSON](../eval/baseline/eval_results.json) and [baseline CSV](../eval/baseline/eval_results.csv)
- [Final JSON](../eval/eval_results.json) and [final CSV](../eval/eval_results.csv)
- [Reproducible runner](../backend/scripts/evaluate_intents.py)

## Actual result and limitations

- 40 original intents executed, 39 passed, one failed (97.5%). All 47 scored MCP calls returned validated results.
- Zero observed safety violations, unauthorized orders or cross-account leaks. The ten supplemental live security checks passed.
- The PostgreSQL suite passed 28 tests, including locking and duplicate checkout. Frontend lint, TypeScript and the production build passed.
- Median initial-turn latency moved from 6.26 s to 4.06 s. Local API charges were zero. Hardware and electricity costs were not measured.
- The source catalog cannot verify cross-contact, and the live run is a finite observation on one local model/runtime. Private challenge acceptance tests were unavailable.

**READY FOR DAY 4 TASK 2**
