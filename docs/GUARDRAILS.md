# Guardrails

- Vegetarian and Jain rules use veg_type and jain_friendly. An empty allergen list means the source lists no allergens. Missing data blocks checkout for users with declared allergens. The service makes no allergen-safety claim.
- Cart mutations and checkout validate opening status, dietary suitability, allergen conflicts, and budget using authoritative prices.
- Confirmation is separate from MCP, requires password re-entry and explicit preview approval, and requires explicit additional approval above INR 2,000.
- Catalog text is serialized as data. It has no path to policy, authentication, or tool execution.
- User-owned rows are scoped by the authenticated account. JWT audience validation keeps the agent credential out of the confirmation route.
- Cancellation is available before preparation. Tracking persists valid sequential transitions and returns history.
