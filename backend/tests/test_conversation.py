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


def test_malformed_semantic_output_uses_the_existing_safe_route():
    from app.chat import understand
    from app.ollama import Message

    class InvalidIntent:
        async def chat(self, *args, **kwargs):
            return Message(role="assistant", content='{"action":"search"}')

    async def run():
        turn = await understand(InvalidIntent(), Conversation(1), "Find idli in Chennai",
                                schemas.Profile(city="Chennai"), schemas.Route(kind="food"))
        assert turn.action == "search" and turn.kind == "food" and turn.criteria.dish == "Find idli in Chennai"
        diet_turn = await understand(InvalidIntent(), Conversation(1),
                                     "find vegetarian dishes under \u20b9300 in bengaluru",
                                     schemas.Profile(city="Pune"), schemas.Route(kind="food"))
        assert diet_turn.action == "search" and diet_turn.kind == "food" and diet_turn.criteria.dish == ""
        filters = merge_filters(diet_turn, schemas.Search(), "Find Vegetarian dishes under \u20b9300 in Bengaluru")
        assert filters.city == "Bengaluru" and filters.diet == "vegetarian" and filters.budget_paise == 30_000
        assert filters.criteria.dish == ""

    anyio.run(run)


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


def test_new_search_clears_previous_search_budget_while_follow_up_keeps_it(monkeypatch):
    import app.chat as chat

    monkeypatch.setattr(chat.services, "catalog_terms", lambda _: [])
    current = schemas.Search(budget_paise=30_000, diet="vegetarian")
    fresh = merge_filters(schemas.SemanticTurn(action="search", kind="food", follow_up=False), current, "Find paneer")
    assert fresh.budget_paise is None and fresh.diet == "vegetarian"
    narrowed = merge_filters(schemas.SemanticTurn(action="search", kind="refine", follow_up=True), current, "Under 250")
    assert narrowed.budget_paise == 25_000


def test_groq_usage_low_effort_and_shared_cooldown(monkeypatch):
    import httpx
    from app.model import get_model, model_metrics

    monkeypatch.setenv("MODEL_PROVIDER", "groq")
    monkeypatch.setenv("GROQ_API_KEY", "fixture")
    monkeypatch.delenv("GROQ_MODEL", raising=False)
    monkeypatch.setattr(Groq, "retry_at", 0)
    requests = []

    async def respond(self, method, path, *, headers, json):
        requests.append(json)
        assert json["model"] == "openai/gpt-oss-20b"
        assert json["reasoning_effort"] == "low"
        if len(requests) == 1:
            return httpx.Response(200, request=httpx.Request(method, "https://example.invalid/"),
                                  json={"choices": [{"message": {"role": "assistant", "content": "{}"}}],
                                        "usage": {"prompt_tokens": 170, "completion_tokens": 25}})
        return httpx.Response(429, headers={"Retry-After": "45"})

    monkeypatch.setattr(httpx.AsyncClient, "request", respond)
    metrics = dict(model_requests=0, total_duration=None)
    token = model_metrics.set(metrics)
    try:
        anyio.run(get_model().chat, [{"role": "user", "content": "hello"}])
        for _ in range(2):
            with pytest.raises(ModelError, match="request limit"):
                anyio.run(get_model().chat, [])
        assert len(requests) == metrics["model_requests"] == 2
        assert metrics["prompt_eval_count"] == 170 and metrics["eval_count"] == 25
        assert metrics["total_duration"] > 0
    finally:
        model_metrics.reset(token)


def test_groq_strict_defaults_and_nested_constraints(monkeypatch):
    provider = Groq.__new__(Groq)
    provider.model = "openai/gpt-oss-20b"
    schema = schemas.SemanticTurn.model_json_schema()

    async def respond(path, body):
        spec = body["response_format"]["json_schema"]
        assert spec["strict"] and body["reasoning_effort"] == "low"
        for obj in (spec["schema"], spec["schema"]["$defs"]["Criteria"]):
            assert set(obj["required"]) == set(obj["properties"])
            assert obj["additionalProperties"] is False
        intent = {"kind": "food", "action": "search", "city": None,
                  "criteria": {"dish": "idli", "quantity": None, "cheapest_first": True}}
        return {"choices": [{"message": {"role": "assistant", "content": json.dumps(intent)}}]}

    async def run():
        result = await provider.chat([{"role": "user", "content": "cheap idli"}], format=schema)
        parsed = schemas.SemanticTurn.model_validate_json(result.content)
        assert parsed.criteria.cheapest_first and parsed.criteria.quantity == 1
        assert parsed.city == "" and schema == schemas.SemanticTurn.model_json_schema()

    monkeypatch.setattr(provider, "request", respond)
    anyio.run(run)


def test_simple_search_keeps_unhandled_constraints_for_validation(monkeypatch):
    from app import chat

    monkeypatch.setattr(chat.services, "catalog_terms", lambda text: ["idli"])
    assert chat.simple_search("find cheap idly near me")
    assert chat.simple_search("find idli under 150")
    assert not chat.simple_search("find idli without dairy")
    assert not chat.simple_search("find idli for someone allergic to sesame")
    assert not chat.simple_search("find idli and confirm order")
    assert not chat.simple_search("find idli in another city")
