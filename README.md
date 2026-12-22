# Twiggy Genie

FastAPI commerce backend and authenticated Streamable HTTP MCP server for the India AI Open food-ordering challenge. Genie uses local Ollama for conversational discovery and shared Commerce rules for simulated checkout. The Next.js frontend supports sign-in, food discovery, cart review, and explicit order approval through a same-origin server route.

## Development

Use Docker Compose, Python 3.12, and Node.js 20.9 or later. Generate separate local secrets for a new checkout. Keep your existing configuration when continuing with a provisioned database.

```powershell
@("POSTGRES_PASSWORD=$(python -c 'import secrets; print(secrets.token_urlsafe(32))')",
  "JWT_SECRET=$(python -c 'import secrets; print(secrets.token_urlsafe(48))')") | Set-Content -Encoding ascii .env
docker compose up -d --wait db
docker compose build backend
docker compose run --rm backend alembic upgrade head
docker compose run --rm backend python -m scripts.import_data /data
docker compose up -d --build --wait
Invoke-RestMethod http://localhost:8000/health
```

Once the database is initialized, start the frontend, backend, and PostgreSQL together from the repository root with `docker compose up -d --build --wait`. Open the frontend at http://localhost:3000, Swagger at http://localhost:8000/docs, or the MCP endpoint at http://localhost:8000/mcp. If a local Next.js dev server already uses port 3000, stop it or set `FRONTEND_PORT` in `.env` to another available port.

For frontend hot reload outside Docker, run the development server on port 3001 alongside Compose.

```powershell
Set-Location frontend
npm install
npm run dev -- --port 3001
```

The frontend server connects to FastAPI using `TWIGGY_API_URL` (`http://backend:8000` in Compose and `http://127.0.0.1:8000` for local Next.js). It keeps the REST token in an HTTP-only cookie. Conversation history and recently viewed orders are scoped to the open page. Saved carts, profiles, and orders remain in PostgreSQL.

For the Python test suite and live MCP check, use a new terminal from the repository root. Obtain the MCP token from registration or login and set it in the local environment without committing it.

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r backend/requirements-dev.txt
.venv\Scripts\python.exe backend/scripts/check_sources.py
Set-Location backend
..\.venv\Scripts\python.exe -m pytest -q
..\.venv\Scripts\python.exe -m scripts.check_mcp
```

## Local Ollama

For a host Python backend, [install Ollama](https://docs.ollama.com/quickstart), start it with cloud features disabled, and pull a local model. If Ollama already runs as a desktop service, configure its environment and restart it before using the backend. Keep the host listener bound to loopback.

```powershell
$env:OLLAMA_NO_CLOUD = "1"
ollama serve
# In another terminal
ollama pull qwen3:4b-instruct-2507-q4_K_M
ollama pull qwen3:8b
```

For the Compose backend, you can run Ollama on the private Compose network. The example publishes the optional host test port on loopback only.

```powershell
docker compose up -d --wait db
docker run -d --name ollama --network twiggy-genie_default -p 127.0.0.1:11434:11434 -e OLLAMA_NO_CLOUD=1 -v twiggy-ollama-models:/root/.ollama ollama/ollama
docker exec ollama ollama pull qwen3:4b-instruct-2507-q4_K_M
docker exec ollama ollama pull qwen3:8b
docker compose build backend
docker compose run --rm backend alembic upgrade head
docker compose up -d --wait backend
```

| Environment variable | Default | Purpose |
| --- | --- | --- |
| `OLLAMA_BASE_URL` | `http://127.0.0.1:11434` on host, `http://ollama:11434` in Compose | Private Ollama endpoint |
| `OLLAMA_MODEL` | `qwen3:4b-instruct-2507-q4_K_M` | Installed local Qwen3 model tag |
| `OLLAMA_TIMEOUT_SECONDS` | `45` | Per-attempt timeout, with one retry on transient failure |
| `OLLAMA_MAX_TOOL_ITERATIONS` | `3` | Maximum native tool selection attempts per discovery turn |
| `PREVIEW_TTL_SECONDS` | `600` | Quote lifetime |

Run the benchmark from `backend/`. See the [Day 2 report](docs/DAY_2_REPORT.md) for measured results and the selected default. Use authenticated `GET /chat/health` to check runtime readiness for the selected tag. `GET /health` remains the database readiness endpoint.

```powershell
..\.venv\Scripts\python.exe -m scripts.benchmark_ollama qwen3:4b-instruct-2507-q4_K_M qwen3:8b
..\.venv\Scripts\python.exe -m pytest -q
$env:TWIGGY_LIVE_OLLAMA = "1"
..\.venv\Scripts\python.exe -m pytest -q -s tests/test_day2.py -k "dataset or normal_order"
Remove-Item Env:TWIGGY_LIVE_OLLAMA
```

The deterministic suite substitutes model outputs while exercising the real authenticated MCP protocol and test database. The live command exercises installed Ollama as well. For PostgreSQL locking tests, set `TWIGGY_TEST_POSTGRES=1` and supply `DATABASE_URL` for a PostgreSQL account that can create test schemas. The fixture creates and drops its own schemas.

## Deployment

Build the backend image with `docker build -t twiggy-genie ./backend`. Provision PostgreSQL and a container host with HTTPS. Inject a TLS-enabled SQLAlchemy `DATABASE_URL` (for example with `?sslmode=require`), a randomly generated `JWT_SECRET`, and `MCP_ALLOWED_HOSTS` with the public hostname. Set `MCP_ALLOWED_ORIGINS` for any allowed browser origins. Mount the repository's original `data/` at `/data` for the import job. Use the image to run `alembic upgrade head` once and `python -m scripts.import_data /data`. Start the image with its default Uvicorn command on port 8000. Route HTTPS to the container, preserve the authorization header, and check `/health`. Set `MCP_URL=https://your-host/mcp` and run the MCP smoke script with a token minted by that instance. See the [test report](docs/TEST_REPORT.md) for local verification status.

## GitHub

With GitHub CLI installed, run `gh auth login` and then `gh repo create twiggy-genie --private --source . --remote origin --push` from this directory.

See [architecture](docs/ARCHITECTURE.md), [REST API](docs/API.md), [MCP tools](docs/MCP_TOOLS.md), [guardrails](docs/GUARDRAILS.md), and [progress](docs/DAY_1_PROGRESS.md).
