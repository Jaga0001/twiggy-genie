# Architecture

REST verifies a REST-audience JWT, while the Streamable HTTP transport verifies an MCP-audience JWT. Both pass the authenticated account ID and validated inputs to shared Python services. SQLAlchemy persists state in PostgreSQL, and Alembic owns schema evolution. The catalog importer stores original JSON records alongside keys and normalized paise prices.

Cart row locks serialize cart mutations, preference changes, previews, and checkout. Each preview binds an account, cart version, expiration, and authoritative quote. REST re-authentication records approval against the preview. Checkout recomputes the quote, consumes the cart, and writes the order and initial history in one transaction. A unique preview reference backs up idempotency. Tracking and cancellation lock the order and materialize elapsed transitions from its saved creation timestamp. Thresholds are cumulative seconds and should remain stable across server restarts.

ETA uses the longest preparation estimate plus straight-line travel at a simulated 20 km/h. The simulator applies zero tax, delivery, and platform fees.

## Conversational flow

1. FastAPI verifies the REST token and checks the conversation owner. The chat adapter issues a scoped MCP token and opens an SDK Streamable HTTP session against the same authenticated ASGI transport that serves external MCP clients.
2. Ollama extracts a typed discovery intent. The adapter combines it with conversation constraints, passes the allowed portion of the discovered MCP schema to Ollama, and validates the native selection and the fully bound arguments before invoking the tool.
3. Commerce combines the request with the current profile and persisted catalog. The adapter validates structured results, passes a restricted projection back to Ollama, and constructs the response from verified records.
4. For clarification questions, the backend chooses what to ask and Ollama writes the wording from the trusted prompt. The backend uses the original wording if Ollama is unavailable or the reply fails validation.
5. Explicit user commands drive cart changes, preview, confirmation, tracking, and cancellation. The adapter records consent via the Commerce confirmation service before invoking `place_order` over MCP. Passwords and tokens stay outside model context.

The worker keeps bounded conversation state for 30 idle minutes. It retains typed filters, verified restaurant and dish references, a pending preview, and a recent order ID. Raw conversation history is discarded. Concurrent turns for the same conversation return 409. For Day 3, use a single backend worker until conversation state is shared across workers. Order, cart, profile, and preview state remain in PostgreSQL.

The dataset supports a fixed dessert group inferred from catalog names and has no separate stock feed. Eligibility uses persisted dish data and restaurant availability. The delivery address comes from the saved profile, and the response projection keeps those coordinates out of chat responses.
