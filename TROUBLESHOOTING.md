# Troubleshooting — SingleStore Cursor plugin

## Local dev: plugin commands or rules not showing

- **Option A:** Open **this repo** as the workspace (not a parent folder).
- **Option B:** Sync to `~/.cursor/plugins/local/singlestore`, enable the local plugin in **Settings → Plugins**, reload—see README.
- Restart Cursor after adding `.cursor/hooks.json` so `workspaceOpen` registers the plugin.
- Check **Customize → Hooks** for errors from `.cursor/register-plugin.mjs` (must emit `{ "pluginPaths": ["…"] }`).
- Run `npm ci && npm run build && npm run validate` after clone or companion/skill changes.
- Plugin MCP guardrails need `companion/dist/mcp-hook.js` (from `npm run build`).
- Skills live under `skills/` (e.g. `singlestore-knowledge`); they are picked up with the plugin root—no extra manifest entry.
- For MCP auth without marketplace **Configure**, use [`.cursor/mcp.json.example`](.cursor/mcp.json.example) → `.cursor/mcp.json` (gitignored).

## Hosted MCP returns 401 or “unauthorized”

- Confirm **SINGLESTORE_MCP_API_KEY** in **Plugins → Configure** (Management API key from the SingleStore portal).
- Rotate the key if expired; avoid pasting keys into project files or git.
- Ensure the MCP URL is exactly `https://mcp.singlestore.com/mcp`.

## Hosted MCP unreachable (timeout, DNS, corporate proxy)

- Check network access to `mcp.singlestore.com`.
- Use **stdio fallback** in user MCP settings:

  ```bash
  uvx singlestore-mcp-server start
  ```

  See [SingleStore MCP server documentation](https://docs.singlestore.com/cloud/ai/singlestore-mcp-server/).

## Writes blocked

- Default is read-only. Set **SINGLESTORE_ALLOW_WRITES** to `true` in plugin configuration.
- Destructive SQL still prompts for approval via the guardrail hook.

## Hook / guardrail errors

- Run `npm run build` in the plugin repo so `companion/dist/mcp-hook.js` exists.
- Hooks use `failClosed: true`; a broken hook blocks MCP calls until fixed.

## Local Docker (`singlestore-local`)

- Docker must be installed and running.
- Script: `bash scripts/start-singlestore-free.sh` (`--stop`, `--rm` supported).
- Credentials are written under `~/.singlestore-free-dev.env` (not committed).
- Connecting the **agent** to a local instance via MCP may require MCP team **R3** (DB credential mode); until then, use Helios hosted MCP for agent SQL.

## MCP team dependencies

| ID | Impact |
| --- | --- |
| R1/R2 | Hosted URL + API key — configured in plugin `mcp.json` |
| R3 | Self-managed / local Docker SQL without Helios cluster IDs |
| R4+ | Signup, scale, etc. (Beta) |
