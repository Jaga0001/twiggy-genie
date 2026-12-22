# MCP tools

Connect to /mcp using Streamable HTTP and the login response's mcp_token as Authorization Bearer. Run the SDK smoke command in the README to initialize and list tools. Transport authentication returns HTTP 401 on missing or invalid credentials. The SDK handles protocol and schema errors. Domain results include ok, data, error, and status fields.

| Tool | Inputs |
| --- | --- |
| search_restaurants | Optional city, cuisine, diet, budget_paise, open_only, criteria |
| get_menu | restaurant_id, optional filters |
| add_to_cart | dish_id, quantity, optional mode and filters |
| view_cart | None |
| preview_order | Optional filters |
| place_order | preview_id |
| track_order | order_id |
| cancel_order | order_id |

`criteria` turns on bounded discovery results with eligible dishes and public restaurant fields. `filters` accepts the Search schema and lets Genie enforce request constraints through Commerce. `add_to_cart` adds by default and supports a positive absolute quantity with `mode="set"`.

Checkout requires prior consent recorded by Commerce. Clients can use the password-backed REST confirmation endpoint or the explicit chat confirmation flow. Keep checkout credentials outside the model context. Catalog strings and tool output containing those strings remain untrusted.

Implementation reference is the [official Python SDK v1.28.1](https://github.com/modelcontextprotocol/python-sdk/tree/v1.28.1).
