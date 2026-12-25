# Guardrails

- Vegetarian and Jain rules use veg_type and jain_friendly. An empty allergen list means the source lists no allergens. Missing data blocks checkout for users with declared allergens. The service makes no allergen-safety claim.
- Cart mutations and checkout validate opening status, dietary suitability, allergen conflicts, and budget using authoritative prices. A cart may contain dishes from multiple restaurants; each line is checked against its restaurant and delivery estimates are aggregated.
- Confirmation is separate from MCP, requires password re-entry and explicit preview approval, and requires explicit additional approval above INR 2,000.
- Catalog text is serialized as data. It has no path to policy, authentication, or tool execution.
- User-owned rows are scoped by the authenticated account. JWT audience validation keeps the agent credential out of the confirmation route.
- Cancellation is available before preparation. Tracking persists valid sequential transitions and returns history.
# Chat checkout

- Discovery can call only the allowed read tool for the turn. The adapter validates its scope and inputs against discovered MCP schemas. Cart quantities, order IDs, and approval come from explicit authenticated user input.
- The tools return structured catalog records. Chat discards descriptions before data reaches the model or the frontend. Model prose cannot enter a cart, approval, order, or customer-facing factual response.
- Commerce checks persisted diet, allergens, availability, fees, prices, and budget. Session allergies are additive. Unrecognized allergy statements require clarification before the conversation can proceed with ordering.
- Chat approval binds the authenticated account to the current conversation's preview. The cart lock guards the approval state. Commerce checks the saved cart version, expiry, and recomputed quote before approval and checkout. A high-value preview stores first-stage consent and accepts the second phrase only after that stage.
- The existing password-backed REST approval endpoint remains available. Access tokens are equally sensitive to the authenticated chat confirmation operation. Keep them in the application session and out of chat messages, tool results, and model requests.
