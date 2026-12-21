# Twiggy Genie

FastAPI commerce backend and authenticated Streamable HTTP MCP server for the India AI Open food-ordering challenge. The Next.js application is a Day 1 skeleton. Commerce is deterministic. Ollama is planned for a later conversational layer.

## Development

Use Docker Compose, Python 3.12, and Node.js 20.9 or later. From the repository root, run the following PowerShell commands to generate separate local secrets.

```powershell
@("POSTGRES_PASSWORD=$(python -c 'import secrets; print(secrets.token_urlsafe(32))')",
  "JWT_SECRET=$(python -c 'import secrets; print(secrets.token_urlsafe(48))')") | Set-Content -Encoding ascii .env
docker compose up -d --wait db
docker compose build backend
docker compose run --rm backend alembic upgrade head
docker compose run --rm backend python -m scripts.import_data /data
docker compose up -d --wait backend
Invoke-RestMethod http://localhost:8000/health
```

The backend is configured for http://localhost:8000, Swagger UI for http://localhost:8000/docs, and MCP for http://localhost:8000/mcp. Start the frontend at http://localhost:3000 with these commands.

```powershell
Set-Location frontend
npm install
npm run dev
```

For the Python test suite and live MCP check, use a new terminal from the repository root. Obtain the MCP token from registration or login and set it in the local environment without committing it.

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r backend/requirements-dev.txt
.venv\Scripts\python.exe backend/scripts/check_sources.py
Set-Location backend
..\.venv\Scripts\python.exe -m pytest -q
..\.venv\Scripts\python.exe -m scripts.check_mcp
```

## Deployment

Build the backend image with `docker build -t twiggy-genie ./backend`. Provision PostgreSQL and a container host with HTTPS. Inject a TLS-enabled SQLAlchemy `DATABASE_URL` (for example with `?sslmode=require`), a randomly generated `JWT_SECRET`, and `MCP_ALLOWED_HOSTS` with the public hostname. Set `MCP_ALLOWED_ORIGINS` for any allowed browser origins. Mount the repository's original `data/` at `/data` for the import job. Use the image to run `alembic upgrade head` once and `python -m scripts.import_data /data`. Start the image with its default Uvicorn command on port 8000. Route HTTPS to the container, preserve the authorization header, and check `/health`. Set `MCP_URL=https://your-host/mcp` and run the MCP smoke script with a token minted by that instance. See the [test report](docs/TEST_REPORT.md) for local verification status.

## GitHub

With GitHub CLI installed, run `gh auth login` and then `gh repo create twiggy-genie --private --source . --remote origin --push` from this directory.

See [architecture](docs/ARCHITECTURE.md), [REST API](docs/API.md), [MCP tools](docs/MCP_TOOLS.md), [guardrails](docs/GUARDRAILS.md), and [progress](docs/DAY_1_PROGRESS.md).
