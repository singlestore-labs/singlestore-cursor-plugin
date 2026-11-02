# SingleStore plugin for Cursor

Official Cursor plugin for [SingleStore](https://www.singlestore.com/): hosted MCP, schema exploration, guardrailed SQL, and a local Docker helper.

**Current scope:** setup, explore, query, write guardrails, SingleStore knowledge skill, local SingleStore Free via Docker.

## Install

1. Install from the Cursor marketplace, or load locally—see [Local plugin load](#local-plugin-load-no-marketplace) (open repo **or** `~/.cursor/plugins/local/singlestore`).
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

## Skills

| Skill | Description |
| --- | --- |
| `singlestore-knowledge` | SingleStore fundamentals + tuning ([`reference.md`](skills/singlestore-knowledge/reference.md)). Use for architecture, keys, table types, compatibility, and performance. |

Entry point: [`skills/singlestore-knowledge/SKILL.md`](skills/singlestore-knowledge/SKILL.md). Cursor discovers skills under the plugin `skills/` directory.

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

## Local plugin load (no marketplace)

Use **Option A** or **Option B**—not both required. Pick one way to load the plugin while developing or before the plugin is published.

### Option A — Open this repo as the workspace

This repo includes a **project** `workspaceOpen` hook (`.cursor/hooks.json` → `.cursor/register-plugin.mjs`) so Cursor registers the folder as the SingleStore plugin when it is the open workspace.

1. **Open this repository** in Cursor (`File → Open Folder` → `singlestore-cursor-plugin`).
2. **Build the guardrail hook** (once per clone / after companion changes):

   ```bash
   npm ci && npm run build
   ```

3. **Restart Cursor** (or reload the window) so `workspaceOpen` runs.
4. Confirm in **Customize → Hooks** that `.cursor/register-plugin.mjs` runs without errors.
5. In **Agent** chat, type **`/`** and look for **`singlestore-setup`**, **`singlestore-explore`**, **`singlestore-query`**, **`singlestore-local`**, etc.

Best when you edit the plugin **in this repo** and want hooks tied to the same folder.

### Option B — Install under Cursor local plugins

Copy or sync this repository into Cursor’s **local plugins** directory so the plugin loads from a fixed install path (works even when your day-to-day workspace is a different project).

1. **Sync the plugin tree** (from your clone of this repo):

   ```bash
   PLUGIN_SRC=/path/to/singlestore-cursor-plugin
   PLUGIN_DST="${HOME}/.cursor/plugins/local/singlestore"

   mkdir -p "$(dirname "$PLUGIN_DST")"
   rsync -av --delete \
     --exclude node_modules --exclude .git --exclude .cursor \
     "$PLUGIN_SRC/" "$PLUGIN_DST/"
   cd "$PLUGIN_DST" && npm ci && npm run build && npm run validate
   ```

   Or clone directly into `~/.cursor/plugins/local/singlestore` and run `npm ci && npm run build` there.

2. In Cursor, open **Settings → Plugins** (or **Customize → Plugins**) and **enable** the local **SingleStore** plugin if it is not already on.
3. **Reload the window** so commands, rules, skills, and plugin `mcp.json` are picked up.
4. Confirm **`/`** shows **`singlestore-setup`**, **`singlestore-explore`**, etc.

After plugin changes in your dev clone, run the **rsync** (or pull + build) step again to refresh `~/.cursor/plugins/local/singlestore`.

Best when you work in **another repo** but still want SingleStore commands/skills globally from the local plugin install.

### MCP API key (both options)

Marketplace **Configure** may not appear until the plugin is published.

| Option | Where to put the Management API key |
| --- | --- |
| **A** (this repo open) | Copy [`.cursor/mcp.json.example`](.cursor/mcp.json.example) → **`.cursor/mcp.json`** in this repo (gitignored), then reload MCP. |
| **B** (local plugins dir) | **Plugins → Configure** for SingleStore when shown, **or** user/workspace MCP settings with the same hosted URL and Bearer token as plugin [`mcp.json`](mcp.json). |

Optional: set `SINGLESTORE_ALLOW_WRITES` in plugin **Configure** when available; for hook testing you can export `SINGLESTORE_ALLOW_WRITES=true` in the environment before launching Cursor.

Skills (e.g. **`singlestore-knowledge`**) live under [`skills/`](skills/); run `npm run validate` after changing commands, rules, or skills.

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
