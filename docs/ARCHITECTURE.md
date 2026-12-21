# Architecture

REST verifies a REST-audience JWT, while the Streamable HTTP transport verifies an MCP-audience JWT. Both pass the authenticated account ID and validated inputs to shared Python services. SQLAlchemy persists state in PostgreSQL, and Alembic owns schema evolution. The catalog importer stores original JSON records alongside keys and normalized paise prices.

Cart row locks serialize cart mutations, preference changes, previews, and checkout. Each preview binds an account, cart version, expiration, and authoritative quote. REST re-authentication records approval against the preview. Checkout recomputes the quote, consumes the cart, and writes the order and initial history in one transaction. A unique preview reference backs up idempotency. Tracking and cancellation lock the order and materialize elapsed transitions from its saved creation timestamp. Thresholds are cumulative seconds and should remain stable across server restarts.

ETA uses the longest preparation estimate plus straight-line travel at a simulated 20 km/h. Day 1 applies zero tax, delivery, and platform fees. Future Ollama integration can call MCP with the scoped token. Keep the REST token and password on the user side.
