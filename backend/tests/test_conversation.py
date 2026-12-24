import json

import anyio
import pytest

from app import schemas
from app.chat import Conversation, allergy_restriction, local_response, merge_filters, normalize, route
from app.model import Groq, ModelError


@pytest.mark.parametrize(("message", "expected"), [
    ("Hey!", "greeting"),
    ("How are you?", "casual"),
    ("Thank you.", "ack"),
    ("Nice!", "ack"),
    ("Okay", "ack"),
    ("Thanks a lot!", "ack"),
    ("What else do you have?", "more"),
    ("Show more please", "more"),
    ("Something cheaper.", "refine"),
    ("Make it vegetarian.", "refine"),
    ("Which one is best?", "compare"),
    ("Tell me about the second dish.", "detail"),
    ("How long will it take?", "detail"),
    ("Actually, I changed my mind.", "reset"),
    ("Add the first one.", "cart"),
    ("Show my cart.", "cart"),
    ("Show the menu for the second restaurant", "menu"),
    ("Find restaurants in Pune", "restaurants"),
    ("Track my order.", "track"),
    ("Cancel my order.", "cancel"),
    ("What's the weather?", "unrelated"),
    ("Show my profile", "profile"),
    ("Checkout", "checkout"),
    ("Confirm order", "confirm"),
])
def test_route(message, expected):
    assert route(normalize(message)).kind == expected


def test_reference_after_ack_and_reset():
    state = Conversation(1)
    state.dishes = [dict(id=f"D000{i}", name=f"Option {i}", price_paise=i * 12345, veg_type="veg",
                         jain_friendly=False, eta_minutes=30 - i) for i in (1, 2)]
    for message in ("Nice!", "Thank you.", "Tell me about the second dish.", "How long will it take?"):
        text = normalize(message)
        answer = local_response(route(text).kind, state, text)
    assert "29 min" not in answer and "28 min" in answer and "D0002" in answer
    assert state.selected_dish == "D0002"
    assert local_response("reset", state, "never mind")
    assert state.selected_dish is None
    assert "?" in local_response("detail", state, "how long will it take")


def test_groq_adapter_uses_the_shared_validation_boundary(monkeypatch):
    provider = Groq.__new__(Groq)
    provider.model = "fixture"

    async def respond(path, body):
        assert path == "chat/completions"
        if "tools" in body:
            message = {"role": "assistant", "content": None, "tool_calls": [{"function": {
                "name": "search_restaurants", "arguments": json.dumps({"city": "Pune"}),
            }}]}
        else:
            assert body["response_format"] == {"type": "json_object"}
            message = {"role": "assistant", "content": '{"action":"search"}'}
        return {"choices": [{"message": message}]}

    async def run():
        result = await provider.chat([], format=schemas.Intent.model_json_schema())
        assert schemas.Intent.model_validate_json(result.content).action == "search"
        plan = await provider.chat([], tools=[{"type": "function"}])
        assert plan.tool_calls[0].function.arguments == {"city": "Pune"}

    monkeypatch.setattr(provider, "request", respond)
    anyio.run(run)


def test_groq_discards_malformed_calls(monkeypatch):
    async def invalid(path, body):
        return {"choices": [{"message": {"role": "assistant", "tool_calls": [{"function": {
            "name": "place_order", "arguments": "invalid",
        }}]}}]}

    provider = Groq.__new__(Groq)
    provider.model = "fixture"
    monkeypatch.setattr(provider, "request", invalid)
    with pytest.raises(ModelError):
        anyio.run(provider.chat, [])


def test_food_spelling_price_and_negative_question_are_not_allergy_requests(monkeypatch):
    import app.chat as chat

    monkeypatch.setattr(chat.services, "catalog_terms", lambda _: ["idli"])
    intent = schemas.SemanticTurn(action="search", kind="food", criteria=schemas.Criteria(dish="Find cheap idli"))
    filters = merge_filters(intent, schemas.Search(), "Find cheap idli near me please")
    assert filters.criteria.dish == "idli"
    assert filters.criteria.cheapest_first and filters.budget_paise is None
    assert chat.services.food_words("idly biriyani") == "idli biryani"
    assert not allergy_restriction("There is no idli?")
    assert allergy_restriction("No peanuts, please")


def test_dietary_follow_up_drops_an_incompatible_old_dish():
    current = schemas.Search(criteria=schemas.Criteria(dish="chicken biryani"))
    intent = schemas.SemanticTurn(action="search", kind="refine", follow_up=True)
    result = merge_filters(intent, current, "Make it vegetarian")
    assert result.diet == "vegetarian" and result.criteria.dish == ""
