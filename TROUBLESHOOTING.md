# Troubleshooting — SingleStore Cursor plugin

## Local dev: plugin commands or rules not showing

- Sync to `~/.cursor/plugins/local/singlestore`, enable the local plugin in **Settings → Plugins**, reload—see README.
- Run `npm ci && npm run build && npm run validate` after clone or companion/skill changes.
- Plugin MCP guardrails need `companion/dist/mcp-hook.js` (from `npm run build`).
- Skills live under `skills/` (e.g. `singlestore-knowledge`); they are picked up with the plugin root—no extra manifest entry.
- For MCP config without the plugin, use [`.cursor/mcp.json.example`](.cursor/mcp.json.example) → `.cursor/mcp.json` (gitignored). It uses the same OAuth block as the plugin.

## Hosted MCP asks you to sign in, or returns 401 / “unauthorized”

- The `singlestore` server uses OAuth (`CLIENT_ID` + scopes in `mcp.json`). Complete the browser sign-in when Cursor prompts you.
- Re-authenticate the `singlestore` server from Cursor's MCP settings if sign-in is stuck or the token has expired.
- Make sure the signed-in SingleStore account has access to the project and clusters you're querying.
- Ensure the MCP URL is exactly `https://mcp.singlestore.com/mcp`.
- Do not paste tokens or keys into project files or chat.

## Hosted MCP unreachable (timeout, DNS, corporate proxy)

- Check network access to `mcp.singlestore.com`.
- Use **stdio fallback** in user MCP settings:

  ```bash
  uvx singlestore-mcp-server start
  ```

  See [SingleStore MCP server documentation](https://docs.singlestore.com/cloud/ai/singlestore-mcp-server/).

## Writes blocked

- Default is read-only. On local stdio MCP, set **SINGLESTORE_ALLOW_WRITES** to `true` in plugin configuration to allow `run_sql` writes. The flag does not apply to hosted Helios.
- Destructive SQL still prompts for approval via the guardrail hook.

## Hook / guardrail errors

- Run `npm run build` in the plugin repo so `companion/dist/mcp-hook.js` exists.
- Hooks use `failClosed: true`; a broken hook blocks MCP calls until fixed.

## Local Docker (`singlestore-local`)

- Docker must be installed and running.
- Script: `bash scripts/start-singlestore-free.sh` (`--stop`, `--rm` supported).
- Credentials are written under `~/.singlestore-free-dev.env` (not committed).
- The hosted MCP server (`https://mcp.singlestore.com/mcp`) is built around Helios clusters. It cannot reach this local container, so it cannot run SQL against it.
- Chat-driven SQL against the local container needs the MCP server's database-credential mode, which is not available yet. Until then, query the container from a terminal client (`mysql` or `docker exec`).
