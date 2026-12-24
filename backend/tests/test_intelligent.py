from test_day1 import client, profile, register
from test_day2 import inference, turn
from app.models import Session, Dish


def test_comparison_context_and_chips(client, inference):
    inference({})
    with client as http:
        auth, _ = register(http)
        profile(http, auth)
        initial = turn(http, auth, "Compare dishes")
        assert not initial["comparison"] and not initial["suggestions"]
        found = turn(http, auth, "Find cheap dishes")
        assert 1 <= len(found["suggestions"]) <= 3
        assert "Compare the first two dishes" in found["suggestions"]
        for request in ("Compare the first two dishes", "Which is cheaper?", "Which offers the best value?"):
            result = turn(http, auth, request, found)
            assert result["comparison"][:2] == found["dishes"][:2]
            assert result["restaurants"][0]["name"] == "R001"
            assert not result["tools_executed"]
        for query in ("Compare the first and first", "Compare the first and ninth"):
            assert not turn(http, auth, query, found)["comparison"]
        assert not turn(http, auth, "Nice", found)["suggestions"]
        assert "Something cheaper" not in result["suggestions"]
        assert all(action in ["Show the menu for R001", "Show more options"] for action in result["suggestions"])
        menu = turn(http, auth, found["suggestions"][-1], found)
        assert menu["tools_executed"] == ["get_menu"]
        assert menu["dishes"] and all(d["restaurant_id"] == "R001" for d in menu["dishes"])
        assert all("menu" not in chip.lower() for chip in menu["suggestions"])
        other, _ = register(http, "other")
        assert http.post("/chat", headers=other, json={"message":"Compare dishes",
                         "conversation_id": found["conversation_id"]}).status_code == 404


def test_group_plan(client):
    with Session.begin() as db:
        for key, price in [("D0001", 18000), ("D0002", 12000), ("D0003", 20000), ("D0004", 1000)]:
            db.get(Dish, key).price = price
    with client as http:
        auth, _ = register(http)
        profile(http, auth, diet="vegetarian", allergens=["dairy"], budget_paise=41000)
        result = turn(http, auth, "Find lunch for two people under \u20b9500.")
        plan = result["meal_plan"]
        assert plan and plan["subtotal_paise"] == 36000 and plan["remaining_paise"] == 5000
        assert [(item["dish_id"], item["quantity"]) for item in plan["items"]] == [("D0001", 2)]
        assert result["tools_executed"] == ["search_restaurants", "get_menu"]
        assert http.get("/cart", headers=auth).json()["items"] == []
        assert http.get("/orders", headers=auth).json() == []
        assert result["suggestions"] == ["Show the menu for R001"]
        unapproved = turn(http, auth, "Confirm order", result)
        assert not unapproved["order"] and not unapproved["tools_executed"] and not unapproved["suggestions"]
        blocked = turn(http, auth, "Dinner for 3 under 900", result)
        assert not blocked["meal_plan"] and not blocked["suggestions"]
        empty = turn(http, auth, "Dinner for 3 under 100", result)
        assert not empty["meal_plan"] and not empty["suggestions"]
        profile(http, auth, diet="vegetarian")
        combo = turn(http, auth, "Dinner for 2 under 500")["meal_plan"]
        assert combo["subtotal_paise"] == 19000 and len(combo["items"]) == 2


def test_unknown_allergen_blocks_planning(client):
    with client as http:
        auth, _ = register(http)
        profile(http, auth)
        result = turn(http, auth, "Lunch for two under 3000, allergic to sesame")
        assert not result["meal_plan"] and not result["tools_executed"] and not result["suggestions"]
        retry = turn(http, auth, "Lunch for two under 3000", result)
        assert not retry["meal_plan"] and not retry["tools_executed"]


def test_group_dish_grounding(client, inference):
    from app import services
    with Session.begin() as db:
        dish = db.get(Dish, "D0001")
        dish.raw = {**dish.raw, "name": "Paneer Biryani"}
    services.catalog_name_words.cache_clear()
    try:
        with client as http:
            auth, _ = register(http)
            profile(http, auth)
            inference({"criteria": {"restaurant": "office"}})
            reply = turn(http, auth, "Order 10 paneer biryanis for the office")
            assert [d["id"] for d in reply["dishes"]] == ["D0001"]
            assert reply["tools_executed"] == ["search_restaurants"]
    finally:
        services.catalog_name_words.cache_clear()
