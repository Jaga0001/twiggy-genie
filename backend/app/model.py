"""Translate provider responses into the same validated chat messages."""
import json
import os
from copy import deepcopy
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from time import monotonic, perf_counter_ns
from typing import Protocol

import httpx

from app.ollama import Message, Ollama, OllamaError as ModelError, model_metrics


class Model(Protocol):
    model: str
    iterations: int

    async def health(self) -> bool: ...

    async def chat(self, messages, *, num_predict=160, **options) -> Message: ...


def strict_schema(schema):
    # Groq requires every field. Null means the provider left a defaulted field unset.
    schema = deepcopy(schema)
    for obj in [schema, *schema.get("$defs", {}).values()]:
        required = obj.get("required", [])
        for name, field in obj["properties"].items():
            field.pop("title", None)
            field.pop("default", None)
            if name not in required and "anyOf" not in field:
                obj["properties"][name] = {"anyOf": [field, {"type": "null"}]}
        obj["required"] = list(obj["properties"])
    return schema


def omit_unset(fields):
    return {key: value for key, value in fields.items() if value is not None}


class Groq:
    iterations = 3
    retry_at = 0.0

    def __init__(self):
        self.model = os.getenv("GROQ_MODEL") or "openai/gpt-oss-20b"
        self.key = os.getenv("GROQ_API_KEY")
        if not self.key:
            raise ModelError("Genie needs a backend Groq API key.")

    async def request(self, path, body=None):
        if monotonic() < Groq.retry_at:
            raise ModelError("Genie has reached its request limit. Please try again later.")
        metrics = model_metrics.get() if body is not None else None
        if metrics is not None:
            metrics["model_requests"] += 1
        started = perf_counter_ns()
        try:
            async with httpx.AsyncClient(base_url="https://api.groq.com/openai/v1/",
                                         timeout=45, trust_env=False) as client:
                response = await client.request("GET" if body is None else "POST", path, json=body,
                                                headers={"Authorization": "Bearer " + self.key})
                if response.status_code == 429:
                    delay = response.headers.get("retry-after", "")
                    try:
                        seconds = int(delay) if delay.isdecimal() else (
                            parsedate_to_datetime(delay) - datetime.now(UTC)
                        ).total_seconds()
                    except (ValueError, TypeError, OverflowError, IndexError):
                        seconds = 60
                    Groq.retry_at = max(Groq.retry_at, monotonic() + max(1, seconds))
                    raise ModelError("Genie has reached its request limit. Please try again later.")
                response.raise_for_status()
                return response.json()
        except (httpx.HTTPError, ValueError):
            raise ModelError("Genie is temporarily unavailable. Please try again later.") from None
        finally:
            if metrics is not None:
                metrics["total_duration"] = (metrics["total_duration"] or 0) + perf_counter_ns() - started

    async def health(self):
        data = await self.request("models")
        return any(row.get("id") == self.model for row in data.get("data", []))

    async def chat(self, messages, *, num_predict=160, **options):
        request = dict(model=self.model, temperature=0, max_completion_tokens=num_predict)
        gpt_oss = self.model.startswith(("openai/gpt-oss-", "@cf/openai/gpt-oss-"))
        if gpt_oss:
            request.update(reasoning_effort="low", max_completion_tokens=max(512, num_predict))
        if "format" in options:
            if gpt_oss:
                schema = strict_schema(options["format"])
                request["response_format"] = {"type": "json_schema", "json_schema": {
                    "name": "reply", "strict": True, "schema": schema,
                }}
            else:
                request["response_format"] = {"type": "json_object"}
                messages = [{"role": "system", "content": "Return JSON matching " +
                             json.dumps(options["format"], separators=(",", ":"))}, *messages]
        if "tools" in options:
            request.update(tools=options["tools"], tool_choice="required")
        result = await self.request("chat/completions", {**request, "messages": messages})
        try:
            metrics = model_metrics.get()
            if metrics is not None:
                usage = result.get("usage") or {}
                for source, target in (("prompt_tokens", "prompt_eval_count"), ("completion_tokens", "eval_count")):
                    count = usage.get(source)
                    if type(count) is int and count >= 0:
                        metrics[target] = (metrics.get(target) or 0) + count
            data = result["choices"][0]["message"]
            if data["role"] != "assistant":
                raise ValueError
            calls = []
            for call in data.get("tool_calls") or []:
                fn = call["function"]
                calls.append({"function": {"name": fn["name"], "arguments": json.loads(fn["arguments"])}})
            content = data.get("content") or ""
            if request.get("response_format", {}).get("type") == "json_schema":
                content = json.dumps(json.loads(content, object_hook=omit_unset))
            return Message(role="assistant", content=content, tool_calls=calls)
        except (KeyError, IndexError, ValueError, TypeError, AttributeError):
            raise ModelError("Invalid Groq response") from None


class Cloudflare(Groq):
    """Workers AI's OpenAI-compatible endpoint uses the shared response parser."""

    def __init__(self):
        self.model = os.getenv("CLOUDFLARE_MODEL") or "@cf/openai/gpt-oss-20b"
        self.key = os.getenv("CLOUDFLARE_API_TOKEN")
        account_id = os.getenv("CLOUDFLARE_ACCOUNT_ID")
        if not self.key or not account_id:
            raise ModelError("Genie needs backend Cloudflare Workers AI credentials.")
        if not account_id.isalnum():
            raise ModelError("Invalid Cloudflare account ID")
        self.base_url = f"https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1/"

    async def health(self):
        # Workers AI's compatible API does not implement GET /models.
        return bool(self.model and self.key and self.base_url)

    async def request(self, path, body=None):
        metrics = model_metrics.get() if body is not None else None
        if metrics is not None:
            metrics["model_requests"] += 1
        started = perf_counter_ns()
        if body is not None:
            body = dict(body)
            if "max_completion_tokens" in body:
                body["max_tokens"] = max(512, body.pop("max_completion_tokens"))
        try:
            async with httpx.AsyncClient(base_url=self.base_url, timeout=45, trust_env=False) as client:
                response = await client.request("GET" if body is None else "POST", path, json=body,
                                                headers={"Authorization": "Bearer " + self.key})
                response.raise_for_status()
                return response.json()
        except httpx.HTTPStatusError as error:
            message = ("Genie's Cloudflare inference limit is temporarily unavailable. Please try again later."
                       if error.response.status_code == 429 else
                       "Genie is temporarily unavailable. Please try again later.")
            raise ModelError(message) from None
        except (httpx.HTTPError, ValueError):
            raise ModelError("Genie is temporarily unavailable. Please try again later.") from None
        finally:
            if metrics is not None:
                metrics["total_duration"] = (metrics["total_duration"] or 0) + perf_counter_ns() - started


def get_model() -> Model:
    provider = os.getenv("MODEL_PROVIDER", "groq").casefold()
    if provider == "ollama":
        return Ollama()
    if provider == "groq":
        return Groq()
    if provider == "cloudflare":
        return Cloudflare()
    raise ModelError("Unsupported model provider")
