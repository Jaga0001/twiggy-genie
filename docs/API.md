# REST API

Use the access token as an Authorization Bearer header after registration or login. OpenAPI at /docs describes request validation. IDs use the original catalog formats or 32 hex characters for previews and orders.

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
| GET /cart | Cart and totals in paise |
| DELETE /cart | Clears the cart and invalidates exposed quotes |
| POST /order-previews | Quote with expiry and high-value requirement |
| POST /order-previews/{preview_id}/confirm | preview_id, password, accept=true, and accept_high_value=true when required |
| POST /orders | preview_id |
| GET /orders/{order_id} | Status, ETA, and history |
| POST /orders/{order_id}/cancel | Cancel before preparation |

Provide delivery coordinates in the profile before previewing. Session tokens expire after one hour. An unknown or foreign order or preview returns 404. A stale preview, expired preview, or ineligible cancellation returns 409.
