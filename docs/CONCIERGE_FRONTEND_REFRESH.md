# Twiggy Genie concierge frontend refresh

The workspace uses cream and parchment surfaces, terracotta actions, cocoa text, and restrained status green. The photography and Georgia welcome headline give the page a food-first entry point. The rest of the interface retains Segoe UI for quick scanning. Only existing local representative photos are used.

## Design changes

- The desktop sidebar and cart remain available while the conversation scrolls. The cart can collapse into the header, where its item count remains visible. The existing mobile navigation and cart drawer remain accessible.
- The welcome screen uses the saved delivery city, dietary preference, and budget when present. The starter prompt respects a saved budget below the default ₹300.
- Dish cards lead the results. The first three are visible immediately, with native keyboard-accessible disclosure for the remainder. Restaurant cards sit below in compact rows with city, cuisine, availability, an estimate when available, and the existing menu action.
- The composer has a clearer focus treatment and desktop keyboard hints. Live chat feedback appears beside the pending message and uses the existing reduced-motion preference. Commerce operations keep their own status feedback.
- Cart and checkout use the same receipt styling, and order details use a timeline of recorded events. Review still presents the server quote and requires the existing explicit confirmation.
- This refresh changes the frontend only. Authentication, catalog data, Ollama and MCP routing, allergy checks, prices, cart operations, and checkout and cancellation rules use their existing implementations.

## Before and after

These captures came from the local Compose app using separate test accounts with the same saved Pune, vegetarian, and ₹350 settings. Discovery and checkout use live catalog and server responses.

| View | Before | After |
| --- | --- | --- |
| Desktop welcome | [Before](screenshots/concierge-before-desktop.png) | [After](screenshots/concierge-after-desktop.png) |
| Mobile welcome | [Before](screenshots/concierge-before-mobile.png) | [After](screenshots/concierge-after-mobile.png) |
| Desktop recommendations | [Before](screenshots/concierge-before-results.png) | [After](screenshots/concierge-after-results.png) |
| Mobile checkout | [Before](screenshots/concierge-before-checkout.png) | [After](screenshots/concierge-after-checkout.png) |
| Desktop order tracking | [Day 3 reference](screenshots/day-3-final-desktop-tracking.png) | [After](screenshots/concierge-after-tracking.png) |

## Verification

- Edge checks at 1,440 and 390 CSS pixels covered the welcome views without horizontal overflow at 390, live Ollama discovery, MCP menu retrieval, adding a real dish, the desktop cart collapse and reopen controls, mobile preview, explicit simulated checkout, and the resulting status timeline.
- TypeScript, ESLint, and the Next.js production build passed. All 28 existing PostgreSQL backend regression tests passed, including allergy restrictions, stale and expired previews, duplicate checkout, and cancellation.

## References

Conversational meal discovery, a visible cart alongside browsing, and clear food photography and pricing informed the design direction. [AI Food Concierge by Md Nuruzzaman](https://dribbble.com/shots/27746387-AI-Food-Concierge-Smart-Meal-Recommendation-App), [Bell Fresh by Md. Shamsul Alam for Fibo Studio](https://dribbble.com/shots/15371084-Bell-Fresh-Food-ordering-dashboard), [RasaGO by Khalid Rijaluddin](https://dribbble.com/shots/26941880-Food-Ordering-App-RasaGO).
