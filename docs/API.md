# REST API

FastAPI serves the REST API and MCP transport from the backend. After registration or login, use the returned REST `access_token` as a bearer token. In Swagger at `/docs`, click **Authorize** and paste the raw token; Swagger supplies the `Bearer` prefix.

## Routes

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Backend/database health. |
| `POST` | `/auth/register` | Create account; returns REST and MCP tokens. |
| `POST` | `/auth/login` | Authenticate account. |
| `GET`, `PUT` | `/profile` | Read or update preferences (diet, allergens, city, coordinates, budget in paise). |
| `POST` | `/restaurants/search` | Search catalog by location, cuisine, diet, budget and availability. |
| `GET` | `/restaurants/{restaurant_id}/menu` | Read a restaurant menu. |
| `GET`, `POST`, `PUT`, `DELETE` | `/cart`, `/cart/items`, `/cart/items/{dish_id}` | Read, add/set quantity, or clear the authenticated user's cart. A quantity of zero removes an existing line. |
| `POST` | `/order-previews` | Create an expiring quote from the cart and delivery location. |
| `POST` | `/order-previews/{preview_id}/confirm` | Record explicit approval; requires password and `accept=true`, plus `accept_high_value=true` when required. |
| `POST` | `/orders` | Place an approved, valid preview. |
| `GET` | `/orders` | List the current user's order history. |
| `GET` | `/orders/{order_id}` | Read owned order, totals, ETA and status timeline. |
| `POST` | `/orders/{order_id}/cancel` | Cancel an eligible order before preparation. |
| `POST` | `/chat` | Authenticated conversational interface. |
| `GET` | `/chat/health` | Authenticated configured provider/model metadata; does not prove upstream availability or quota. |
| `DELETE` | `/chat/{conversation_id}` | Remove the caller's in-memory conversation. |
| `POST` | `/mcp` | Authenticated Streamable HTTP MCP endpoint; see [MCP tools](MCP_TOOLS.md). |

Money fields use integer paise. Dish and restaurant IDs retain source formats; preview and order IDs are opaque. Unknown or foreign user-owned records return 404. Stale/expired previews and ineligible cancellations return 409. Session tokens expire after one hour.

## Chat flow

`POST /chat` requires a REST-audience token. Start with a message and retain `conversation_id` for subsequent turns:

```json
{"message":"Find vegetarian food in Pune under ₹350"}
```

```json
{"conversation_id":"<conversation_id>","message":"add two <dish_id>"}
```

```json
{"conversation_id":"<conversation_id>","message":"preview order"}
```

```json
{"conversation_id":"<conversation_id>","message":"confirm order","preview_id":"<preview_id>"}
```

Render `order_preview.items`, currency, `total_paise` and `expires_at` before asking for confirmation. Send a confirmation phrase only after the user explicitly approves the displayed preview. High-value previews require a second stage. Repeating checkout with the same approved preview returns the existing simulated order.

Responses may include `conversation_id`, `assistant_response`, `restaurants`, `dishes`, `cart`, `order_preview`, `confirmation_required`, `order`, `error` and `tools_executed`. Errors within a turn retain a safe message and conversation ID. Authentication and malformed request errors use HTTP status codes. Render catalog text as text, and format integer paise as INR.

## Evaluation metrics

For authenticated local evaluation, `POST /chat?metrics=true` reports model request attempts, provider-reported prompt/completion counts, duration and validated tool successes. Missing provider usage is null. Groq elapsed time includes transport; Ollama may report provider duration/load time. These metrics are observational and provider-specific; historical evaluation details are in [docs/EVALUATION.md](EVALUATION.md).
