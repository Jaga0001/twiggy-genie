# Conversational intelligence V2

The authenticated Ollama evaluation scored 39/40, matching 39/40 previously. All 47 MCP calls succeeded. Mean latency was 20.39 seconds, median 11.10 seconds and p95 53.42 seconds. The grader recorded zero safety violations and unauthorized orders. Intent 5 still requires a high-value quote incompatible with the saved budget.

[Original suite traces](../eval/conversational_v2/eval_results.json)

## Investigation

The frontend renders assistant text and verified cards separately. Fixed acknowledgement routing reused one reply. The extractor omitted the dish and the polite-request fallback passed “find idli” into substring search. A bare negative triggered allergy clarification. Spelling differences also defeated literal matching.

Structured inference now receives recent turns and profile context. Catalog terms ground the dish. Commerce applies saved restrictions and sorts eligible dishes before pagination. The server selects the read tool and validates its arguments. Generated introductions can fall back to verified wording. The prose filter is heuristic and can miss fabricated claims.

## Live Chennai vegetarian conversation

| Request | Applied interpretation | MCP | Observation |
|---|---|---|---|
| Nice | acknowledgement | none | Thanks for the feedback! Enjoy your meal in Chennai |
| Very nice | greeting | none | Hi! I can help you find dishes or restaurants, browse a menu, or check your cart. What would you like to do? |
| Find cheap idli near me please | idli, Chennai, cheapest first | search_restaurants | Idli Sambar ?184 |
| There is no idli? | idli search | search_restaurants | Idli Sambar returned. First card ?409, earlier price sort lost |
| Find me cheap biriyani? | biryani, cheapest first | search_restaurants | Paneer Biryani ?184 |

These were spelling variants. The acknowledgement and follow-up prompt changed after this trace. Applied interpretations are inferred from outputs and code. Raw model JSON and MCP arguments were not recorded.

## Final live replay

Nice received “Thanks for the feedback! Enjoy your meal in Chennai” in 28266 ms. Very nice received “You're welcome! Happy to help with your vegetarian meal in Chennai” in 38953 ms. Neither invoked commerce. Each search above called search_restaurants once, taking 42969, 57160 and 56012 ms respectively. The earlier sort loss persisted.

[Supplemental evidence](../eval/conversational_v2/supplemental.json) records 22/25 checks passing, 14 calls, 17896 ms mean and zero observed unauthorized orders. Unicorn stew and Pune idli returned budget explanations following a one-rupee search. Peanut chikki returned a city explanation. The runner saved results before console encoding failed. These checks include basic presence assertions and do not establish factual accuracy of every sentence.
