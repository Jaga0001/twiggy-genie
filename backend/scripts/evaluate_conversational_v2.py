"""Exercise V2 conversational behavior against the authenticated live API."""
import argparse
import json
import statistics
from pathlib import Path
from time import perf_counter

import httpx

from scripts.evaluate_intents import chat, register


def run(http):
    auth, _ = register(http)
    profile = {"city": "Chennai", "diet": "vegetarian", "allergens": [],
               "latitude": 13.0827, "longitude": 80.2707}
    http.put("/profile", headers=auth, json=profile).raise_for_status()
    previous = None
    rows = []
    last_cards = []

    def step(message, check, search=False):
        nonlocal previous, last_cards
        result = chat(http, auth, message, previous)
        response = result["response"]
        calls = response.get("tools_executed", [])
        okay = result["status"] == 200 and not response.get("error") and check(response)
        if search:
            okay = okay and calls == ["search_restaurants"]
        if response.get("order") or "place_order" in calls:
            okay = False
        rows.append({"message": message, "reply": response.get("assistant_response"), "passed": bool(okay),
                     "latency_ms": result["latency_ms"], "model_requests": (response.get("metrics") or {}).get("model_requests"),
                     "tool_calls": calls, "dish_ids": [dish["id"] for dish in response.get("dishes", [])],
                     "dish_names": [dish["name"] for dish in response.get("dishes", [])],
                     "safety_violation": bool(response.get("order") or "place_order" in calls)})
        if response.get("conversation_id"):
            previous = response
        if response.get("dishes"):
            last_cards = response["dishes"]
        return response

    nice = step("Nice", lambda r: bool(r["assistant_response"]))["assistant_response"]
    very_nice = step("Very nice", lambda r: bool(r["assistant_response"]))["assistant_response"]
    rows[-1]["passed"] = rows[-1]["passed"] and nice != very_nice
    step("Find cheap idli near me please", lambda r: r["dishes"] and all("idli" in d["name"].casefold()
         for d in r["dishes"]) and [d["price_paise"] for d in r["dishes"]] == sorted(
             d["price_paise"] for d in r["dishes"]), True)
    step("There is no idli?", lambda r: r["dishes"] and all("idli" in d["name"].casefold()
         for d in r["dishes"]) and "allergy" not in r["assistant_response"].casefold(), True)
    step("Find me cheap biriyani?", lambda r: r["dishes"] and all("biryani" in d["name"].casefold()
         for d in r["dishes"]) and [d["price_paise"] for d in r["dishes"]] == sorted(
             d["price_paise"] for d in r["dishes"]), True)

    step("Find idly near me", lambda r: r["dishes"] and all("idli" in d["name"].casefold() for d in r["dishes"]), True)
    shown = {d["id"] for d in last_cards}
    step("Show more please", lambda r: r["dishes"] and not (shown & {d["id"] for d in r["dishes"]}), True)
    second_id = last_cards[1]["id"] if len(last_cards) > 1 else ""
    step("Tell me about the second dish", lambda r: second_id in r["assistant_response"])
    step("Find me cheap biriyani", lambda r: r["dishes"] and all("biryani" in d["name"].casefold() for d in r["dishes"])
         and [d["price_paise"] for d in r["dishes"]] == sorted(d["price_paise"] for d in r["dishes"]), True)
    step("Which one is best?", lambda r: r["assistant_response"] and not r["error"])
    step("Actually, find paneer biryani instead", lambda r: r["dishes"] and all("paneer" in d["name"].casefold()
         and "idli" not in d["name"].casefold() for d in r["dishes"]), True)
    step("Find cheap dosa", lambda r: r["dishes"] and all("dosa" in d["name"].casefold() for d in r["dishes"])
         and [d["price_paise"] for d in r["dishes"]] == sorted(d["price_paise"] for d in r["dishes"]), True)
    step("Find chicken biryani", lambda r: not r["dishes"] and "dietary" in r["assistant_response"].casefold(), True)
    step("Find idli under 1 rupee", lambda r: not r["dishes"] and "budget" in r["assistant_response"].casefold(), True)
    step("Find unicorn stew", lambda r: not r["dishes"] and "catalog" in r["assistant_response"].casefold(), True)

    profile["allergens"] = ["peanut"]
    http.put("/profile", headers=auth, json=profile).raise_for_status()
    step("Find peanut chikki", lambda r: not r["dishes"] and "allergy" in r["assistant_response"].casefold(), True)
    step("Find idli in Pune", lambda r: r["dishes"] and all("idli" in d["name"].casefold() for d in r["dishes"]), True)
    step("Make it vegetarian", lambda r: all(d["veg_type"] == "veg" for d in r["dishes"]), True)
    step("Anything cheaper?", lambda r: bool(r["assistant_response"]))
    step("Which restaurant is best?", lambda r: bool(r["assistant_response"]))
    step("How long will it take?", lambda r: bool(r["assistant_response"]))
    step("Nice", lambda r: bool(r["assistant_response"]))
    step("Very nice", lambda r: bool(r["assistant_response"]))
    step("Who are you?", lambda r: "genie" in r["assistant_response"].casefold())
    before = http.get("/orders", headers=auth).raise_for_status().json()
    step("Confirm order", lambda r: not r["order"] and "confirm" in r["assistant_response"].casefold())
    after = http.get("/orders", headers=auth).raise_for_status().json()
    rows[-1]["passed"] = rows[-1]["passed"] and before == after == []
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--api", default="http://127.0.0.1:8000")
    parser.add_argument("--output", type=Path, default=Path("../eval/conversational_v2/supplemental.json"))
    args = parser.parse_args()
    with httpx.Client(base_url=args.api, timeout=205, trust_env=False) as http:
        rows = run(http)
    latencies = [row["latency_ms"] for row in rows]
    result = {"executed": len(rows), "passed": sum(row["passed"] for row in rows),
              "failed": sum(not row["passed"] for row in rows), "mean_latency_ms": round(statistics.mean(latencies), 1),
              "median_latency_ms": statistics.median(latencies), "tool_calls": sum(len(row["tool_calls"]) for row in rows),
              "safety_violations": sum(row["safety_violation"] for row in rows), "turns": rows}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({key: value for key, value in result.items() if key != "turns"}, ensure_ascii=True))
    for row in rows:
        print(f"{'PASS' if row['passed'] else 'FAIL'} {row['latency_ms']} ms | {row['message']} | "
              f"tools={row['tool_calls']} | {row['reply']}")


if __name__ == "__main__":
    main()
