# Day 1 test report

| Check | Actual result |
| --- | --- |
| Original CSV and JSON verification | Passed. 120 restaurant IDs and 3,000 dish IDs match across formats. Dish-to-restaurant relationships match and resolve. |
| Python compilation | Passed with Python 3.12.16. |
| Isolated guardrail and schema assertions | Nine passed using the installed FastAPI and Pydantic environment. |
| Docker Compose configuration | Validated with `docker compose config -q` and placeholder environment values. |
| Pytest | Attempted. Python reported `No module named pytest`. PyPI installation failed with Windows socket error 10013. |
| PostgreSQL migration and ingestion | Blocked. Docker could not connect to its daemon, and no native PostgreSQL client was available on PATH. |
| Backend and MCP execution | Blocked by unavailable runtime packages including the MCP SDK and SQLAlchemy. Code targets the official SDK v1.28.1 documentation. |
| Frontend startup | Blocked. The offline npm install lacked a cached Tailwind PostCSS package. |
| External deployment | Pending. No authenticated free deployment target was supplied or found among the available deployment tools. |
| GitHub repository | Pending. GitHub CLI was unavailable. See README for creation instructions. |

The Pytest suite includes an SDK client against the Streamable HTTP ASGI endpoint. It requires installing the development requirements to run. The current suite uses SQLite. PostgreSQL migration, row locking, and startup still require a PostgreSQL verification run. Database import counts are unverified. The source counts above come directly from the supplied files.
