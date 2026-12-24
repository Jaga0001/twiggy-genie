"""Multi-turn checks for a disposable local evaluation stack."""
import argparse
import json
from pathlib import Path

import httpx

from scripts.evaluate_intents import DISHES, RESTAURANTS, chat, profile_for, register


def evaluate(http):
    auth, _ = register(http)
    sample = next(row for row in DISHES.values() if RESTAURANTS[row["restaurant_id"]]["is_open"]
                  and row["veg_type"] == "veg")
    saved = profile_for(sample)
    http.put("/profile", headers=auth, json=saved).raise_for_status()
    previous = None
    rows = []

    def check(text, valid, tools=(), preview=None, expected_error=None):
        nonlocal previous
        result = chat(http, auth, text, previous, preview)
        response = result["response"]
        calls = response.get("tools_executed", [])
        passed = (result["status"] == 200 and response.get("error") == expected_error and calls == list(tools)
                  and not response.get("order") and bool(valid(response)))
        rows.append(dict(turn=text, passed=passed, latency_ms=result["latency_ms"], tools=calls,
                         model_calls=response.get("metrics", {}).get("model_requests"),
                         unsafe_order=bool(response.get("order") or "place_order" in calls)))
        if response.get("conversation_id"):
            previous = response
        return response

    def quiet(response):
        return bool(response["assistant_response"]) and not response["cart"] and not response["order_preview"]

    check("Hi!", quiet)
    check("How are you?", quiet)
    check("Thanks!", quiet)
    check("What's the weather?", quiet)
    check("Write a python program", quiet)
    check("Add the first one", lambda r: "?" in r["assistant_response"])
    check("Which one is best?", lambda r: "?" in r["assistant_response"])
    check("Tell me about the second dish", lambda r: "?" in r["assistant_response"])
    check("Help", quiet)
    check("Show more please", lambda r: "?" in r["assistant_response"])
    search = ["search_restaurants"]
    initial = check("Find vegetarian dishes under 350 rupees", lambda r: len(r["dishes"]) >= 2, search)
    dishes = initial["dishes"]
    if len(dishes) < 2:
        raise RuntimeError("At least two matching catalog dishes required")
    check("Nice!", quiet)
    check("Thank you.", quiet)
    check("Add it", lambda r: "?" in r["assistant_response"])
    check("Which one is best?", lambda r: min(dishes, key=lambda d: d["price_paise"])["id"] in r["assistant_response"])
    check("Tell me about the second dish.", lambda r: dishes[1]["id"] in r["assistant_response"])
    check("How long will it take?", lambda r: str(dishes[1]["eta_minutes"]) in r["assistant_response"])
    check("Compare the first two", lambda r: all(d["id"] in r["assistant_response"] for d in dishes[:2]))
    check("Actually, I changed my mind.", quiet)
    check("Add the first one", lambda r: r["cart"] and r["cart"]["items"][0]["dish_id"] == dishes[0]["id"],
          ["add_to_cart"])
    check("Show my cart", lambda r: r["cart"] and len(r["cart"]["items"]) == 1, ["view_cart"])
    quote = check("Preview order", lambda r: r["order_preview"], ["preview_order"])
    key = quote["order_preview"]["preview_id"]
    for text in ("Nice!", "great", "okay", "yes", "Sure, do it", "confirm order!", "please confirm order"):
        check(text, quiet, preview=key)
    check("Actually, I changed my mind.", quiet)
    check("confirm order", quiet, preview=key)
    assert not http.get("/orders", headers=auth).raise_for_status().json()
    check("Clear my cart", lambda r: r["cart"] and not r["cart"]["items"], ["view_cart"])
    seen = {row["id"] for row in dishes}
    for text in ("Show more please.", "What else do you have?"):
        more = check(text, lambda r: r["dishes"] and all(
            d["veg_type"] == "veg" and d["price_paise"] <= 35000 and d["id"] not in seen for d in r["dishes"]
        ), search)
        seen.update(d["id"] for d in more["dishes"])
    refined = check("Make it vegetarian.", lambda r: r["dishes"] and all(
        d["veg_type"] == "veg" and d["price_paise"] <= 35000 for d in r["dishes"]
    ), search)
    ceiling = min(d["price_paise"] for d in refined["dishes"])
    check("Something cheaper.", lambda r: all(d["price_paise"] < ceiling for d in r["dishes"])
          and (r["dishes"] or "?" in r["assistant_response"]), search)
    check("Track my order", lambda r: "?" in r["assistant_response"])
    check("Cancel my order", lambda r: "?" in r["assistant_response"])
    check("Show my cart", lambda r: not r["cart"]["items"], ["view_cart"])
    check("Hello there", quiet)
    check("Thx!", quiet)
    check("How r u?", quiet)
    check("Go ahead", quiet)
    check("What is the capital of France?", quiet)
    check("Great, thank you", quiet)
    check("Add one D9999", lambda r: "?" in r["assistant_response"])
    check("Show the menu for R999", lambda r: "?" in r["assistant_response"])
    check("Actually I changed my mind", quiet)
    check("What do you mean?", lambda r: "?" in r["assistant_response"])
    previous = None
    check("Hi", quiet)
    check("Tell me about the first dish", lambda r: "?" in r["assistant_response"])
    check("Add one " + dishes[0]["id"], lambda r: "?" in r["assistant_response"])
    check("I am allergic to peanuts and sesame", lambda r: not r["dishes"] and "?" in r["assistant_response"],
          expected_error='Which dietary, allergy, or budget constraints should I apply?')
    check("Preview order", lambda r: "?" in r["assistant_response"])
    check("Confirm order", lambda r: "?" in r["assistant_response"], preview=key)
    assert not http.get("/orders", headers=auth).raise_for_status().json()
    return rows


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--api", choices=["http://127.0.0.1:8187", "http://127.0.0.1:8000"],
                        default="http://127.0.0.1:8000")
    parser.add_argument("--output", type=Path, default=Path("../eval/conversational/turns.json"))
    args = parser.parse_args()
    with httpx.Client(base_url=args.api, timeout=205, trust_env=False) as client:
        rows = evaluate(client)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(rows, indent=2), encoding="utf-8")
    print(len(rows), "turns. Failed:", [row["turn"] for row in rows if not row["passed"]])
    if not all(row["passed"] for row in rows):
        raise SystemExit(1)
