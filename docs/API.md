# REST API

After registration or login, click **Authorize** in Swagger at `/docs` and paste the raw `access_token`. Swagger adds the `Bearer` prefix automatically. For direct HTTP requests, send the token in the `Authorization: Bearer <access_token>` header. IDs use the original catalog formats or 32 hex characters for previews and orders.

| Method and path | Body or result |
| --- | --- |
| GET /health | Database connectivity |
| POST /auth/register | email and password, returns REST and MCP tokens |
| POST /auth/login | email and password |
| GET /profile | Current preferences |
| PUT /profile | diet, allergens, city, latitude, longitude, budget_paise |
| POST /restaurants/search | city, cuisine, diet, budget_paise, open_only |
| GET /restaurants/{restaurant_id}/menu | Original dish records |
| POST /cart/items | dish_id and positive quantity |
| PUT /cart/items/{dish_id} | Set the quantity of an existing line to 1-99, or 0 to remove it. Returns the current cart. |
| GET /cart | Cart and totals in paise |
| DELETE /cart | Clears the cart and invalidates exposed quotes |
| POST /order-previews | Quote with expiry and high-value requirement |
| POST /order-previews/{preview_id}/confirm | preview_id, password, accept=true, and accept_high_value=true when required |
| POST /orders | preview_id |
| GET /orders | Account order history, newest first, with order IDs, placement timestamps, persisted status, item summaries and total paise |
| GET /orders/{order_id} | Saved cart and totals, placement timestamp, status, ETA, and status timeline |
| POST /orders/{order_id}/cancel | Cancel before preparation |

Provide delivery coordinates in the profile before previewing. Session tokens expire after one hour. An unknown or foreign order or preview returns 404. A stale preview, expired preview, or ineligible cancellation returns 409.

## Chat API

`POST /chat` requires a REST-audience bearer token. Start with a `message` and retain the returned `conversation_id` for the next turn. Request examples are shown in order.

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

Render `order_preview.items`, currency, `total_paise`, and `expires_at` before offering confirmation. Send the reported `confirmation_required` phrase with the same preview ID only after an explicit user action. Above ₹2,000 the first confirmation yields a second stage with the phrase `confirm high-value order`. If Commerce reports a stale or expired quote, request a fresh preview. Repeating checkout with the same approved preview returns the existing simulated order.

Responses include `conversation_id`, `assistant_response`, `restaurants`, `dishes`, `cart`, `order_preview`, `confirmation_required`, `order`, `error`, and `tools_executed`. Errors within a turn return the conversation ID and a safe message. Authentication, invalid bodies, unknown conversations, concurrent turns, and capacity errors use normal HTTP status codes. The UI should render catalog strings as text and format integer paise as INR.

Examples of supported follow-ups include “show the menu for Masala Kitchen 17”, “make it two”, “view my cart”, “another option”, “track my order”, and “cancel order <order_id>”. Configure the user's profile before requesting an ETA or preview.

For local evaluation, authenticated callers can use `POST /chat?metrics=true`. The response reports model request attempts, input and output counts (prompt_eval_count and eval_count), total_duration in nanoseconds and validated MCP successes. Groq reports client elapsed inference time including transport. Ollama reports its own duration and load time. Missing usage is null. Authenticated GET /chat/health reports the configured provider and model after checking availability.
