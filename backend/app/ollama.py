import ipaddress
import os
import re
from contextvars import ContextVar

import anyio
import httpx
from pydantic import BaseModel, Field


model_metrics: ContextVar[dict | None] = ContextVar("model_metrics", default=None)


class OllamaError(Exception):
    pass


class Function(BaseModel):
    name: str
    arguments: dict


class ToolCall(BaseModel):
    function: Function


class Message(BaseModel):
    role: str
    content: str = ""
    tool_calls: list[ToolCall] = Field(default_factory=list, max_length=4)


class Ollama:
    def __init__(self):
        self.model = os.getenv("OLLAMA_MODEL", "qwen3:4b-instruct-2507-q4_K_M")
        self.timeout = float(os.getenv("OLLAMA_TIMEOUT_SECONDS", "45"))
        self.iterations = int(os.getenv("OLLAMA_MAX_TOOL_ITERATIONS", "3"))
        url = httpx.URL(os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434"))
        hostname = url.host
        local = hostname in {"localhost", "host.docker.internal", "ollama"}
        try:
            address = ipaddress.ip_address(hostname)
            local = address.is_loopback or any(address in network for network in (
                ipaddress.ip_network("10.0.0.0/8"), ipaddress.ip_network("172.16.0.0/12"),
                ipaddress.ip_network("192.168.0.0/16"), ipaddress.ip_network("fc00::/7"),
            ))
        except ValueError:
            pass
        if (not local or url.scheme not in {"http", "https"} or url.userinfo
                or url.path != "/" or url.query or url.fragment):
            raise ValueError("Ollama requires a private base URL")
        if not re.fullmatch(r"qwen3:[a-zA-Z0-9._-]+", self.model) or "cloud" in self.model.casefold():
            raise ValueError("Configure a local Qwen3 tag")
        if not 1 <= self.timeout <= 180 or not 1 <= self.iterations <= 6:
            raise ValueError("Invalid Ollama timeout or iteration limit")
        self.url = url

    async def request(self, path, body=None):
        async with httpx.AsyncClient(base_url=self.url, trust_env=False, timeout=self.timeout) as client:
            for attempt in range(2):
                metrics = model_metrics.get() if path == "/api/chat" else None
                if metrics is not None:
                    metrics["model_requests"] += 1
                try:
                    with anyio.fail_after(self.timeout):
                        response = await client.request("GET" if body is None else "POST", path, json=body)
                        response.raise_for_status()
                        result = response.json()
                        if metrics is not None and isinstance(result, dict):
                            for field in ("prompt_eval_count", "eval_count", "total_duration", "load_duration"):
                                value = result.get(field)
                                if isinstance(value, int):
                                    metrics[field] = (metrics[field] or 0) + value
                        return result
                except (httpx.TransportError, TimeoutError):
                    pass
                except httpx.HTTPStatusError as error:
                    if error.response.status_code not in {429, 502, 503, 504}:
                        break
                except ValueError:
                    break
                if attempt == 0:
                    await anyio.sleep(0.2)
        raise OllamaError("Local model unavailable")

    async def health(self):
        data = await self.request("/api/tags")
        return isinstance(data, dict) and any(
            isinstance(model, dict) and model.get("name") == self.model for model in data.get("models") or []
        )

    async def chat(self, messages, *, num_predict=160, **options):
        # Ollama's generic 4B tag currently resolves to a thinking-only checkpoint.
        think = "tools" in options and self.model in {"qwen3:4b", "qwen3:4b-thinking"}
        result = await self.request("/api/chat", {
            "model": self.model, "messages": messages, "stream": False, "think": think,
            "options": {"temperature": 0, "num_predict": num_predict, "num_ctx": 4096}, **options,
        })
        try:
            message = Message.model_validate(result["message"])
            if message.role != "assistant":
                raise ValueError
            return message
        except (KeyError, TypeError, ValueError):
            raise OllamaError("Invalid local model response") from None
