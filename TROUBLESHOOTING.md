# Troubleshooting — SingleStore Cursor plugin

## Local dev: plugin commands or skills not showing

- Sync to `~/.cursor/plugins/local/singlestore`, enable the local plugin in **Settings → Plugins**, reload—see README.
- Run `npm run validate` from the plugin root after cloning or changing commands or skills.
- Skills live under `skills/` (e.g. `singlestore-knowledge`); they are picked up with the plugin root—no extra manifest entry.

## Hosted MCP asks you to sign in, or returns 401 / “unauthorized”

- The `singlestore` server uses OAuth (`CLIENT_ID` + scopes in `mcp.json`). Complete the browser sign-in when Cursor prompts you.
- Re-authenticate the `singlestore` server from Cursor's MCP settings if sign-in is stuck or the token has expired.
- Make sure the signed-in SingleStore account has access to the project and clusters you're querying.
- Ensure the MCP URL is exactly `https://mcp.singlestore.com/mcp`.
- Do not paste tokens or keys into project files or chat.

## Hosted MCP unreachable (timeout, DNS, corporate proxy)

- Check network access to `mcp.singlestore.com`.
- If you're behind a corporate proxy or firewall, allow HTTPS to `mcp.singlestore.com`.
- Restart the `singlestore` server from Cursor's MCP settings, then retry.
- While MCP is unavailable, [use `mysql` in a terminal](#run-sql-with-mysql-in-a-terminal).
- See [SingleStore MCP server documentation](https://docs.singlestore.com/cloud/ai/singlestore-mcp-server/).

## Run SQL with mysql in a terminal

Use the `mysql` client if `execute_query` is missing, returns an error, or cannot run your SQL. The tool only accepts one read-only `SELECT` on a Starter database; dedicated clusters and statements such as `SHOW`, `EXPLAIN`, and DDL need a SQL client. The query tuning agent is for advice, not a fallback executor.

For Helios, get the host, **port**, database, and database username from `get_connection_info` or **Clusters → Connect → CLI Client** in the [Cloud Portal](https://portal.singlestore.com). Use an existing SQL login with permission for the operation; MCP OAuth is not a MySQL password. Download the CA bundle from the portal, then run this in your terminal, substituting your connection details:

```bash
mysql --host=HOST --port=PORT --user=DB_USER --password \
  --ssl-mode=VERIFY_IDENTITY --ssl-ca=/path/to/singlestore_bundle.pem --database=DB_NAME
```

Enter the password at the prompt, then run the SQL at `mysql>`. For local Docker, use the container's host, mapped port, and credentials instead (see below).

## Local Docker (`singlestore-local`)

- Docker must be installed and running.
- Script: `bash scripts/start-singlestore-free.sh` (`--stop`, `--rm` supported).
- Credentials are written under `~/.singlestore-free-dev.env` (not committed).
- The hosted MCP server (`https://mcp.singlestore.com/mcp`) is built around Helios clusters. It cannot reach this local container, so it cannot run SQL against it.
- Chat-driven SQL against the local container needs the MCP server's database-credential mode, which is not available yet. Until then, query the container from a terminal client (`mysql` or `docker exec`).
