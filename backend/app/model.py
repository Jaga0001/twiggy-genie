"""Translate provider responses into the same validated chat messages."""
import json
import os
from typing import Protocol

import httpx

from app.ollama import Message, Ollama, OllamaError as ModelError, model_metrics


class Model(Protocol):
    iterations: int

    async def health(self) -> bool: ...

    async def chat(self, messages, *, num_predict=160, **options) -> Message: ...


class Groq:
    iterations = 3

    def __init__(self):
        self.model = os.getenv("GROQ_MODEL")
        self.key = os.getenv("GROQ_API_KEY")
        if not self.model or not self.key:
            raise ModelError("Configure GROQ_MODEL and GROQ_API_KEY")

    async def request(self, path, body=None):
        try:
            async with httpx.AsyncClient(base_url="https://api.groq.com/openai/v1/",
                                         timeout=45, trust_env=False) as client:
                response = await client.request("GET" if body is None else "POST", path, json=body,
                                                headers={"Authorization": "Bearer " + self.key})
                response.raise_for_status()
                return response.json()
        except (httpx.HTTPError, ValueError):
            raise ModelError("Groq unavailable") from None

    async def health(self):
        data = await self.request("models")
        return any(row.get("id") == self.model for row in data.get("data", []))

    async def chat(self, messages, *, num_predict=160, **options):
        request = dict(model=self.model, temperature=0, max_completion_tokens=num_predict)
        if "format" in options:
            request["response_format"] = {"type": "json_object"}
            messages = [*messages, {"role": "user", "content": "Return JSON matching " + json.dumps(options["format"])}]
        if "tools" in options:
            request.update(tools=options["tools"], tool_choice="required")
        metrics = model_metrics.get()
        if metrics is not None:
            metrics["model_requests"] += 1
        result = await self.request("chat/completions", {**request, "messages": messages})
        try:
            data = result["choices"][0]["message"]
            if data["role"] != "assistant":
                raise ValueError
            calls = []
            for call in data.get("tool_calls") or []:
                fn = call["function"]
                calls.append({"function": {"name": fn["name"], "arguments": json.loads(fn["arguments"])}})
            return Message(role="assistant", content=data.get("content") or "", tool_calls=calls)
        except (KeyError, IndexError, ValueError, TypeError, AttributeError):
            raise ModelError("Invalid Groq response") from None


def get_model() -> Model:
    provider = os.getenv("MODEL_PROVIDER", "ollama").casefold()
    if provider == "ollama":
        return Ollama()
    if provider == "groq":
        return Groq()
    raise ModelError("Unsupported model provider")
