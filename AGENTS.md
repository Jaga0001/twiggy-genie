# Twiggy Genie engineering instructions

- Keep the original data files and identifiers intact. Run the source checker and importer when changing ingestion.
- Share commerce logic between REST and MCP. Authenticate at the transport and scope all user data in the service.
- Represent money in integer paise and derive prices and availability from persisted catalog records.
- Use Alembic for schema changes and pytest for regression coverage. Include PostgreSQL verification for locking changes.
- Keep passwords, database credentials, and tokens out of Git, logs, and model context.
- Check changes against the official challenge brief when it becomes available.
