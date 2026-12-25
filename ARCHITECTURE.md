# Twiggy Genie architecture

## System architecture

```mermaid
flowchart LR
  Browser[Browser / Next.js UI]
  Vercel[Vercel Next.js frontend]
  Render[Render FastAPI backend + MCP]
  DB[(Supabase PostgreSQL)]
  AI["Cloudflare Workers AI<br/>@cf/zai-org/glm-4.7-flash"]
  Browser -->|HTTPS, same-origin UI/API proxy| Vercel
  Vercel -->|HTTPS, TWIGGY_API_URL| Render
  Browser -->|HTTPS + MCP bearer token| Render
  Render -->|SQLAlchemy / TLS| DB
  Render -->|"OpenAI-compatible HTTPS<br/>server-side credentials"| AI
```

The frontend is a Next.js app. Its server-side API route proxies browser requests to FastAPI through `TWIGGY_API_URL`; the backend does not need broad browser CORS for that path. External MCP clients connect to the same FastAPI service at `/mcp`. PostgreSQL is authoritative for account, catalog, cart, preview and order state. Inference is advisory and never supplies authoritative prices or availability.

## Data model

```mermaid
erDiagram
  users ||--o| preferences : "stores profile"
  users ||--o| carts : "owns active cart"
  carts ||--o{ cart_items : "contains"
  dishes ||--o{ cart_items : "selected in"
  restaurants ||--o{ dishes : "offers"
  users ||--o{ order_previews : "requests"
  order_previews ||--o| orders : "places idempotent"
  users ||--o{ orders : "owns"
  orders ||--o{ order_items : "snapshots"
  dishes ||--o{ order_items : "references"
  orders ||--o{ order_status_history : "records"

  users {
    int id PK
    string email UK "max 254 chars"
    string password "hashed"
  }
  preferences {
    int user_id PK, FK
    json profile "diet, allergies, budget, coords"
  }
  restaurants {
    string id PK "source identifier"
    json raw "original catalog record"
  }
  dishes {
    string id PK "source identifier"
    string restaurant_id FK
    int price "integer paise"
    json raw "original catalog record"
  }
  carts {
    int user_id PK, FK
    int version "optimistic/row lock"
  }
  cart_items {
    int user_id PK, FK
    string dish_id PK, FK
    int quantity
  }
  order_previews {
    string id PK
    int user_id FK
    int version "matched cart version"
    int expires "unix timestamp"
    json quote "computed totals & ETA"
    bool confirmed "REST approval"
    bool chat_accepted "high-value chat stage"
  }
  orders {
    string id PK
    int user_id FK
    string preview_id FK, UK "prevents duplicate orders"
    int created "unix timestamp"
    json quote "immutable snapshot"
    string status "lifecycle state"
  }
  order_items {
    string order_id PK, FK
    string dish_id PK, FK
    int quantity
    int unit_price "integer paise at checkout"
  }
  order_status_history {
    int id PK
    string order_id FK "unique with status"
    string status "unique with order_id"
    int timestamp "unix timestamp"
  }
```

The catalog importer preserves source JSON records and stable IDs while storing normalized integer-paise prices for validation. Preference profile values, quote snapshots and order totals are JSON payloads. Cart/order item rows preserve dish references and quantities; order item unit prices are recorded at checkout. `preview_id` is unique on orders to prevent duplicate placement.

## Authentication, isolation and guardrails

- REST verifies a REST-audience JWT. MCP transport verifies an MCP-audience JWT. The authenticated user ID is passed to shared services; service queries and mutations scope user-owned data to that ID.
- Passwords and tokens do not enter model context. The frontend stores its REST token in an HTTP-only cookie. MCP bearer tokens are supplied by authenticated clients.
- REST and MCP invoke the same commerce services. Cart mutations, previews and checkout use row locks/transactions. Checkout rechecks the quote, consumes the cart and records order plus initial status event atomically; a unique preview reference supports idempotency.
- Carts may contain dishes from multiple restaurants. Each line is validated against its persisted restaurant, and delivery estimates are aggregated for the quote.
- Prices and restaurant/dish availability come from persisted catalog records. Money is represented in integer paise. User diet/allergy/budget constraints are validated by deterministic services at discovery and commerce boundaries.
- Checkout requires explicit consent recorded against a valid preview before placement. Tracking and cancellation verify ownership and eligible state transitions.
- MCP `Host` and browser `Origin` restrictions are configured with `MCP_ALLOWED_HOSTS` and `MCP_ALLOWED_ORIGINS`; production values must be exact deployed hosts/origins.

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

## AI and MCP request flow

```mermaid
sequenceDiagram
  participant U as User
  participant W as Next.js / FastAPI
  participant M as Model adapter
  participant T as Authenticated MCP service
  participant C as Shared commerce service
  participant D as PostgreSQL
  U->>W: Conversational request (REST JWT)
  W->>W: Verify user and conversation ownership
  W->>M: Bounded context + request intent
  M-->>W: Typed intent / optional tool selection
  W->>T: Call approved tool with scoped MCP token
  T->>C: Validated arguments + authenticated user ID
  C->>D: Read/write catalog or user-owned commerce data
  D-->>C: Persisted records
  C-->>W: Validated deterministic result
  W-->>U: Grounded response and contextual suggestions
  Note over W,C: Confirmation is checked by Commerce before place_order
```

The provider adapter in `backend/app/model.py` is selected with `MODEL_PROVIDER`. Docker Compose defaults to host Ollama for local development; production is configured for Cloudflare Workers AI using the OpenAI-compatible endpoint and `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, and `CLOUDFLARE_MODEL=@cf/zai-org/glm-4.7-flash`. Groq remains another selectable alternative. API credentials stay in the backend environment. Intent extraction/tool selection may be model-assisted; services validate all arguments and derive commerce facts from the database. Simple supported search requests can take a deterministic path and avoid an inference call. Follow-up suggestions can be formed from verified results without another call.

## Technical decisions and trade-offs

| Decision | Benefit | Trade-off / limit |
| --- | --- | --- |
| FastAPI REST and MCP share Python commerce services | One set of validation, ownership and ordering rules | Transport authentication and schemas remain separate. |
| SQLAlchemy with PostgreSQL and Alembic | Durable user/order state and explicit schema evolution | Deployment must run migrations and one-time source import before traffic. |
| Preserve catalog raw JSON and normalized paise price | Source traceability with exact integer money calculations | Some catalog attributes remain JSON rather than fully normalized columns. |
| Model provider adapter | Cloudflare is the configured provider; Groq/Ollama remain options | Current GLM live quality, latency and quota are not measured in repository evidence. |
| In-memory bounded conversation context | Simple, bounded context and low persistence complexity | Restart loses context; multi-worker continuity is not guaranteed. Use one backend worker until shared state is implemented. |
| Simulated delivery/fees and order lifecycle | Demonstrates commerce flow without external services | No real dispatch, inventory, payment or fulfillment integration. |

## Release security status

A tracked historical SQLite database contains email-shaped personal data, including one non-reserved-domain indicator. Its owner and data origin are unconfirmed. Do not publish the current Git history until reviewed and, if needed, remediated with explicit approval. No history rewrite has been performed. A limited credential pattern scan found no high-confidence key or database URL password, but a dedicated scanner was unavailable. Production database identity, migrations, catalog import and production MCP behavior remain unverified. The owner confirms the deployment works.

## Production deployment

1. **Vercel:** deploy the `frontend` Next.js project and set server-only `TWIGGY_API_URL=https://<render-service-host>`.
2. **Render:** deploy the `backend` Dockerfile as a web service. It binds `0.0.0.0:8000`, so set `PORT=8000` (Render's default is 10000). Set `DATABASE_URL`, a unique `JWT_SECRET`, `MODEL_PROVIDER=cloudflare`, Cloudflare credentials/model, and exact MCP host/origin allowlists.
3. **Supabase:** provision PostgreSQL and use a TLS-required SQLAlchemy URL (`postgresql+psycopg://...?...sslmode=require`). Use a direct connection when reachable from Render; otherwise validate the Supabase session-mode pooler for the persistent Render service. Run `alembic upgrade head`, then run `python -m scripts.import_data <path-to-data>` once from a trusted checkout that can read the original root `data/` files. The backend image intentionally does not contain that dataset and startup does not import it.
4. **Cloudflare Workers AI:** provide account ID, API token and model only to the Render backend. Keep billing settings within the chosen free allocation; the application cannot report the remaining account quota.
5. Verify HTTPS, registration/login cookies, database readiness, dataset counts, one-user isolation, commerce guardrails and authenticated MCP from clean sessions. Public live-link/incognito status stays pending until an actual deployment is tested.
