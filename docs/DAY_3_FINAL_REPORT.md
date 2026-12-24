# Twiggy Genie — Day 3 final report

**READY FOR DAY 4 for local simulated use.** Completion uses the existing Next.js app, FastAPI, authenticated MCP transport, PostgreSQL, and local Ollama Qwen3 4B Instruct. Recommendation cards remain the entry point for discovery, menus, and adding items.

## Completed commerce flows

- The cart displays the persisted lines and server-calculated subtotal, delivery fee, platform fee, tax, and total. Desktop and mobile controls increment, decrement, remove a line, and clear the cart. Chat and controls update the same displayed cart from backend responses.
- Review shows the quoted contents, quantity, charges, delivery estimate, and expiration. The first confirmation places a normal simulated order. Above ₹2,000, the first click records consent and shows a separate confirmation. Only that second click can place the high-value order. The backend checks ownership, cart version, saved preferences, quote expiry, stored prices, and existing orders.
- Order history comes from persisted account-owned orders. Detail shows the saved line items and prices, status timeline, and delivery estimate. Refresh requests the current backend status. Cancellation is offered while the status is Confirmed and is subject to backend enforcement.
- Existing backend row locks serialize cart edits and checkout. Order details project only customer-visible fields from the stored quote. No schema migration was required.

## Local verification

Live browser tests ran against the local Compose stack on PostgreSQL, through the same-origin authentication proxy. Discovery used the installed local Ollama model. MCP timings below are elapsed browser observations for each chat turn.

| Scenario | Observed result |
| --- | --- |
| Registration and profile | Registered through the browser form and saved Pune, vegetarian, and delivery coordinates. |
| Discovery | Indian restaurants in Pune returned recommendation cards through search_restaurants in 35.7 s. |
| Menu | The R017 card returned its real menu through get_menu in 16.0 s. |
| Allergies | With gluten saved in the profile, adding the previously shown D0401 was rejected in 220 ms. The cart stayed empty. |
| Cart changes | Added D0401 and D0402 through add_to_cart. Incremented D0401 to two, decremented it to one, and removed D0402. Verified persisted quantities after each change. |
| Stale preview | Reviewed D0401 and then changed its quantity in a second request. Confirmation returned “Preview is stale” and placed no order. |
| Standard checkout | A ₹343 preview placed one simulated order after one explicit click and emptied the cart. |
| High-value checkout | Six D0401 items produced an authoritative ₹2,058 total. First confirmation returned the second stage with no order. Second confirmation invoked place_order in 221 ms. Replaying the same approved preview returned the same order ID. |
| History and tracking | The newly placed order appeared in persisted history. Its details showed six units, snapshot prices and a Confirmed timeline entry. Refresh fetched current status. |
| Cancellation | Cancelling the confirmed order produced a Cancelled status and a new timeline entry. |
| Cross-account isolation | A second account saw an empty cart and empty history. Looking up or cancelling the first account's order produced 404. |
| Responsive layout | Edge verified checkout in a 390 px mobile viewport and tracking at 1,440 px. The review dialog stayed within the viewport without horizontal overflow. |

Frontend ESLint, TypeScript checking, and the production build passed. Backend pytest passed **26 tests on PostgreSQL**, including the concurrent duplicate-checkout regression, plus expiry and changed-price rejection. SQLite passed 25 with the PostgreSQL-only locking test skipped.

- [Mobile high-value review](screenshots/day-3-final-mobile-review.png)
- [Desktop tracking and timeline](screenshots/day-3-final-desktop-tracking.png)

## Known limitations

- Status updates on refresh. The backend may reject a cancellation if preparation has already started since the last refresh.
- Chat checkout needs a live conversation and a fresh quote after a backend restart or conversation expiry. The cart and placed orders are persisted independently.
- Delivery times and charges come from the existing simulator. All orders remain simulated, and public deployment was outside this work.
- The official challenge brief was unavailable in the workspace.

## Delivery location follow-up

Checkout now offers **Use my location** when a saved location is missing. After browser approval, it saves the coordinates in the authenticated profile and requests a fresh preview. Profile also offers location sharing through the browser. Mobile Edge verification covered permission denial, retry, saved coordinates, the server-calculated delivery estimate, and zero orders created during preview.
