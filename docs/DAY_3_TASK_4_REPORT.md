# Day 3 Task 4 — Restaurant and dish recommendation cards

Task 3 was marked ready after its authenticated chat, desktop build, and mobile verification. Task 4 reuses the same Next.js chat, FastAPI session, local Ollama model, and authenticated MCP transport.

## Completed

- Restaurant cards show the catalog name, city, cuisine, and open status. Where available, the card displays the backend ETA of a matching dish and labels it accordingly. View menu sends the verified restaurant ID through the existing chat command and renders the returned filtered menu in the conversation.
- Dish cards show the original catalog name and ID, restaurant name from the structured restaurant results, integer-paise price formatted in INR, diet and Jain classification, disclosed allergens, availability, and server ETA when present. Card operations use the original ID.
- The existing submit lock prevents concurrent clicks. Cards report successful additions only after the backend returns a cart. Rejections display the actual backend error. Closed restaurants and unavailable dishes have disabled controls.
- Results use responsive grids, a pending skeleton, inline errors, and an empty-result prompt. Checkout confirmation and full cart management remain outside this task.

## Catalog and image mapping

The original catalog has 120 restaurants and 3,000 dishes, with 230 distinct display names. Portion variants share a representative image. Raw restaurants include ratings, hours, location coordinates and a price band. The conversational projection exposes the venue name, city, cuisine, ID and open state. Dish results expose name, linked restaurant ID, price in paise, dietary fields, allergen labels, availability and delivery ETA. Ratings and precise location stay outside the cards.

The local photo map reuses the repository's WebP images for dosa, pav bhaji, thali, paneer bowls, veg manchurian, aloo paratha, peanut chikki, upma, veg Hakka noodles, and gulab jamun. The same rules serve recommendations and cart thumbnails. Unmatched dishes and failed source images use a labeled illustrative bowl photo. If the fallback file also fails, the component shows the existing food icon. No external image requests or new catalog records were needed.

## Verification

Edge exercised the Compose frontend and PostgreSQL-backed FastAPI with local Ollama Qwen3 4B Instruct and authenticated MCP. Desktop was tested at 1,440 CSS pixels and mobile at 390. Browser assertions compared every rendered sample ID, restaurant name, and dish price to the original JSON catalog.

| Check | Observed result |
| --- | --- |
| Restaurant and dish cards | Search returned six restaurants and six dishes in 4.7 s. Rendered IDs, names, city, cuisine, open status and prices matched the original catalog. |
| View menu | Clicking Masala Kitchen 17 submitted R017 and executed get_menu. All 17 returned dishes belonged to R017. The menu rendered in 13.9 s. |
| Add to cart | Clicking D0402 executed add_to_cart in 264 ms. The returned cart contained D0402 with quantity one and the UI announced the update. |
| Rejected stale card | Saving a gluten restriction and then clicking the previously rendered D0401 executed add_to_cart in 274 ms. The card turn displayed “Dish conflicts with declared allergens”. The persisted cart matched its previous contents. |
| Unavailable dish | The authenticated backend regression marked a previously recommended fixture dish unavailable and confirmed its stale add was rejected with “Dish is unavailable”. The cart remained empty. |
| Missing image | An unmatched live menu card rendered the illustrative fallback. Dispatching a load error on a representative menu image also switched that card to the fallback. |
| Empty result | A ₹1 limit returned zero dishes through search_restaurants in 9.1 s and rendered the empty-result prompt. |
| Responsive layout | Verified no document overflow at the tested desktop and mobile widths. The loading skeleton and disabled menu action appeared during the live request. |

TypeScript, ESLint and the production build passed. Backend pytest returned 24 passed and one skipped PostgreSQL locking test. The live browser tests ran against PostgreSQL. This task changes response projections and leaves database schema and locking untouched.

- [Desktop restaurant results](screenshots/day-3-task-4-desktop.png)
- [Mobile menu and dish card](screenshots/day-3-task-4-mobile.png)

## Modified files

- frontend/components/recommendation-cards.tsx
- frontend/components/app-shell.tsx
- frontend/components/genie-api.ts
- frontend/app/globals.css
- backend/app/schemas.py
- backend/app/services.py
- backend/tests/test_day2.py
- docs/screenshots/day-3-task-4-desktop.png
- docs/screenshots/day-3-task-4-mobile.png

## Known limitations

- Availability reflects the catalog and is checked again on every addition. There is no separate stock feed.
- ETA depends on saved delivery coordinates and the matching dish's preparation time. The catalog cannot verify cross-contact.
- Representative photography covers selected dish families. Other families use the shared fallback.
- Menu expansion applies current conversation and saved profile filters. A cold or restarted backend may still require a fresh conversation, as documented in Task 3. The official challenge brief was unavailable in the workspace.

**READY FOR TASK 5**
