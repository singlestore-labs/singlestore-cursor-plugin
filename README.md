# SingleStore plugin for Cursor

Official Cursor plugin for [SingleStore](https://www.singlestore.com/): hosted MCP, schema exploration, guardrailed SQL, and a local Docker helper.

**Current scope:** setup, explore, query, write guardrails, local SingleStore Free via Docker. Additional PRD commands ship in Beta.

## Install

1. Install this plugin from the Cursor marketplace (or load the repo as a development plugin).
2. Open **Plugins → Configure** and set:
   - **SINGLESTORE_MCP_API_KEY** — SingleStore Management API key (required for hosted MCP).
   - **SINGLESTORE_ALLOW_WRITES** — optional; set to `true` to allow DML/DDL through guardrails (default read-only).
3. Reload MCP if prompted. The plugin registers server **`singlestore`** at `https://mcp.singlestore.com/mcp`.

## Commands

| Command | Description |
| --- | --- |
| `singlestore-setup` | Verify API key, MCP health, and capability matrix (`/singlestore:setup`) |
| `singlestore-explore` | Summarize schema, shard keys, indexes (`/singlestore:explore`) |
| `singlestore-query` | Natural language → read-only SQL (`/singlestore:query`) |
| `singlestore-local` | Start SingleStore Free in Docker (`/singlestore:local`) |

## MCP profiles

| Transport | Config | Typical SQL path |
| --- | --- | --- |
| **Hosted Helios** (plugin default) | `mcp.json` → `https://mcp.singlestore.com/mcp` | Management tools (`list_clusters`, …); schema/query via **`chat_with_query_tuning_agent`** when Aura is enabled—not direct **`run_sql`**. |
| **Local stdio** | `uvx singlestore-mcp-server start` | Direct **`run_sql`** (see fallback below). |

Commands **singlestore-setup**, **singlestore-explore**, and **singlestore-query** branch on which tools the connected server exposes.

## Guardrails

- Read-only SQL by default; writes require `SINGLESTORE_ALLOW_WRITES=true`.
- Destructive statements (`DROP`, `TRUNCATE`, unbounded `DELETE`/`UPDATE`) require user confirmation via the MCP hook (`ask`).
- Hook enforcement targets MCP **`run_sql`** (stdio MCP); hosted agent tools have their own read-only constraints on the server.

## Local MCP fallback

If hosted MCP is unreachable, use local stdio (documented in [TROUBLESHOOTING.md](TROUBLESHOOTING.md)):

```json
{
  "mcpServers": {
    "singlestore": {
      "command": "uvx",
      "args": ["singlestore-mcp-server", "start"]
    }
  }
}
```

Requires Python 3.10+ and [uvx](https://docs.astral.sh/uv/guides/tools/). OAuth is handled by the MCP server.

## Local plugin load (Option A — no marketplace)

This repo includes a **project** `workspaceOpen` hook so Cursor loads the folder as the SingleStore plugin when you open it as the workspace.

1. **Open this repository** in Cursor (`File → Open Folder` → `singlestore-cursor-plugin`).
2. **Build the guardrail hook** (once per clone / after companion changes):

   ```bash
   npm ci && npm run build
   ```

3. **Restart Cursor** (or reload the window) so `workspaceOpen` runs.
4. Confirm in **Customize → Hooks** that `.cursor/register-plugin.mjs` runs without errors.
5. In **Agent** chat, type **`/`** and look for **`singlestore-setup`**, **`singlestore-explore`**, etc.

**API key for local dev:** marketplace **Configure** may not appear until the plugin is published. Copy [`.cursor/mcp.json.example`](.cursor/mcp.json.example) to **`.cursor/mcp.json`**, paste your Management API key, and reload MCP (**Settings → MCP**). That file is gitignored.

Optional: set `SINGLESTORE_ALLOW_WRITES` in plugin **Configure** when available; for hook testing you can export `SINGLESTORE_ALLOW_WRITES=true` in the environment before launching Cursor.

## Development

```bash
npm ci
npm run build    # companion/dist/mcp-hook.js for hooks
npm test
npm run validate
```

Tested hosted MCP: `https://mcp.singlestore.com/mcp`. Local stdio fallback: PyPI `singlestore-mcp-server` (see [MCP server docs](https://docs.singlestore.com/cloud/ai/singlestore-mcp-server/)).

## License

MIT
