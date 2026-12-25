# Production database initialization report

**Status: PENDING — no production database connection or write has been attempted.** The backend process has no `DATABASE_URL` configured. The user confirmed project reference `xenlacuhwoxhqfqfgsxa`, a new empty project, and that the Data API is disabled. No credential was requested in chat or written to disk.

## Preflight inspected

- SQLAlchemy engine creation is centralized in `backend/app/models.py` and reads `DATABASE_URL` from the process environment.
- Alembic uses that engine through `backend/alembic/env.py`; existing revisions are `0001` and `0002` (current head `0002`). No schema change was made.
- `backend/scripts/import_data.py` validates JSON/CSV IDs and dish-to-restaurant references, then upserts only `Restaurant` and `Dish` rows. It does not import local users, preferences, carts, previews, orders or conversations.
- The original-data checker passed: 120 restaurants and 3,000 dishes with matching IDs and relationships. Source data was not modified.
- Production migration, import, database counts, duplicate checks and Supabase Data API exposure are **not verified** because a target connection and project identity were not supplied. Do not run migrations until the intended new project is confirmed.

## Secure connection procedure

Use the Supabase session pooler URL with `postgresql+psycopg://` and `sslmode=require`. The pooler username should identify the intended project (typically `postgres.<project-ref>`). Never put the URL in chat, a command argument, `.env`, shell history, or this report.

In a local PowerShell session, after confirming the project reference and that its Data API is disabled or restricted, use a hidden prompt and keep the value only in the current process environment:

```powershell
$secureUrl = Read-Host "Paste the Supabase session-pooler DATABASE_URL (hidden)" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureUrl)
try {
  $env:DATABASE_URL = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
  # Validate scheme, pooler host, sslmode=require, and the project reference here
  # without printing $env:DATABASE_URL.
  Set-Location backend
  ..\.venv\Scripts\python.exe -m alembic current
  ..\.venv\Scripts\python.exe -m alembic upgrade head
  ..\.venv\Scripts\python.exe -m scripts.import_data ..\data
  # Run sanitized SQLAlchemy counts and relationship checks here.
} finally {
  Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  $secureUrl.Dispose()
}
```

The comment is an intentional stop point: the project reference must be checked against the intended new project before any schema or data writes. `alembic current` is a read-only check; if the target has unexpected existing data or revisions, stop and investigate instead of importing. The importer is idempotent for catalog IDs, but do not use it to overwrite an unconfirmed database.

## Verification results

| Check | Result |
| --- | --- |
| Original source dataset checker | **PASS:** 120 restaurants and 3,000 dishes; matching source IDs and relationships. |
| Supabase target/session-pooler/TLS | **PENDING:** no `DATABASE_URL` supplied to the execution process. |
| Intended new database confirmation | **PASS (user-confirmed):** project reference `xenlacuhwoxhqfqfgsxa`; user says project is new and empty. Connection-level identity check is still pending. |
| Supabase Data API disabled/inaccessible | **PASS (user-confirmed):** user reports Data API disabled. No independent dashboard check was possible. |
| Alembic migration to `0002` | **NOT RUN** |
| Restaurant/dish import | **NOT RUN** |
| Production counts, duplicate IDs and foreign-key relationships | **NOT RUN** |
| Local accounts/conversations/carts/orders migrated | **NO:** no local database was read or copied. |
| AI inference/backend deployment | **NOT RUN** |

The current computer-use channel is unavailable, and no secret-safe way to inject a hidden URL into the agent's process was available. The user can run the commands in the secure connection procedure locally in a PowerShell process, or configure a secure process-environment injection and notify the agent without sharing the value. Then update this report with only sanitized migration revision, row counts, relationship checks and Data API status. Never include the connection URL or token.
