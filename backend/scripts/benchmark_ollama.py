import asyncio
import os
import sys
from statistics import median
from time import perf_counter

from app.ollama import Ollama, OllamaError
from app.schemas import Intent


async def main():
    for tag in sys.argv[1:] or ("qwen3:8b", "qwen3:4b-instruct-2507-q4_K_M", "qwen3:4b"):
        os.environ["OLLAMA_MODEL"] = tag
        model = Ollama()
        if not await model.health():
            print(f"{tag} | model unavailable")
            continue
        messages = [{"role": "system", "content": "Extract JSON intent. Use action search for food recommendations. "
                                                   "Convert rupees to paise by multiplying by 100."},
                    {"role": "user", "content": "Find vegetarian food in Pune up to 300 rupees."}]
        native = [
            {"role": "system", "content": "Do not explain. Immediately call the tool with the supplied arguments."},
            {"role": "user", "content": "Call search_restaurants with city Pune. /no_think"},
        ]
        tools = [{"type": "function", "function": {
            "name": "search_restaurants", "description": "Search by city",
            "parameters": {"type": "object", "properties": {"city": {"type": "string"}}, "required": ["city"]},
        }}]
        times = []
        phase = "intent"
        schema = Intent.model_json_schema()
        schema["required"] = ["action", "city", "diet", "budget_paise"]
        try:
            for run in range(3):
                start = perf_counter()
                phase = "intent"
                intent = Intent.model_validate_json((await model.chat(messages, format=schema)).content)
                middle = perf_counter()
                phase = "native tool"
                result = await model.chat(native, tools=tools, num_predict=320,
                                          keep_alive=0 if run == 2 else "5m")
                phase = "assertions"
                times.append((round((middle - start) * 1000), round((perf_counter() - middle) * 1000)))
                print(f"{tag} | sample {run + 1} | typed city={intent.city!r}, diet={intent.diet}, "
                      f"budget_paise={intent.budget_paise}, action={intent.action} | "
                      f"native={[call.function.name for call in result.tool_calls]}")
                assert intent.action == "search" and intent.city.casefold() == "pune"
                assert intent.budget_paise == 30_000 and intent.diet == "vegetarian"
                assert len(result.tool_calls) == 1
                assert result.tool_calls[0].function.name == "search_restaurants"
                assert result.tool_calls[0].function.arguments == {"city": "Pune"}
            print(f"{tag} | cold extract/tool ms={times[0]} | warm pairs ms={times[1:]}"
                  f" | warm total median ms={median(sum(pair) for pair in times[1:])} | PASS")
        except (OllamaError, AssertionError, ValueError) as error:
            print(f"{tag} | FAIL during {phase} ({type(error).__name__}) | completed pairs ms={times}")
        finally:
            try:
                await model.request("/api/generate", {"model": tag, "keep_alive": 0})
            except OllamaError:
                pass


if __name__ == "__main__":
    asyncio.run(main())
