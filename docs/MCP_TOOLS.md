# MCP tools

Connect to `/mcp` using Streamable HTTP and the login response's `mcp_token` as a bearer token. Transport authentication returns HTTP 401 for missing or invalid credentials. Tool results include `ok`, `data`, `error`, and `status` fields.

| Tool | Inputs |
| --- | --- |
| `search_restaurants` | Optional `city`, `cuisine`, `diet`, positive integer `budget_paise`, strict boolean `open_only`, and optional `criteria` |
| `get_menu` | `restaurant_id` (`R` plus three digits), optional `filters` |
| `add_to_cart` | `dish_id` (`D` plus four digits), integer `quantity` 1–99, optional `mode` (`add` or `set`) and `filters` |
| `view_cart` | No arguments |
| `preview_order` | Optional `filters` |
| `place_order` | `preview_id` (32 lowercase hexadecimal characters) |
| `track_order` | `order_id` (opaque ID) |
| `cancel_order` | `order_id` (opaque ID) |

`criteria` enables bounded discovery results with eligible dishes and public restaurant fields. `filters` accepts the shared Search schema and lets Genie apply request constraints through Commerce. `add_to_cart` adds by default and supports an absolute positive quantity with `mode="set"`. A cart may contain dishes from multiple restaurants.

`Search` fields are `city` and `cuisine` strings (up to 80 characters), `diet` (`any`, `vegetarian`, `jain`, `nonvegetarian`, or `egg`), optional positive integer `budget_paise`, `open_only` (boolean), and optional `criteria`. `Criteria` supports `cheapest_first`, `dish`, `restaurant`, `allergens`, `max_eta_minutes` (1–240), `min_spice` (1–5), `quantity` (1–99), dessert `category`, and `exclude_dish_ids`. Unknown fields are rejected by the shared schemas.

Checkout requires prior consent recorded by Commerce. Clients can use the password-backed REST confirmation endpoint or the explicit chat confirmation flow. Keep checkout credentials outside the model context. Catalog strings and tool output containing those strings remain untrusted.

Implementation reference is the [official Python SDK v1.28.1](https://github.com/modelcontextprotocol/python-sdk/tree/v1.28.1).
