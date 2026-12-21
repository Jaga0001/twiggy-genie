import asyncio
import os

import httpx
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client


async def main():
    url = os.environ.get("MCP_URL", "http://localhost:8000/mcp")
    async with httpx.AsyncClient(headers={"Authorization": "Bearer " + os.environ["MCP_TOKEN"]}) as http:
        async with streamable_http_client(url, http_client=http) as (read, write, _):
            async with ClientSession(read, write) as session:
                await session.initialize()
                print(sorted(tool.name for tool in (await session.list_tools()).tools))


if __name__ == "__main__":
    asyncio.run(main())

