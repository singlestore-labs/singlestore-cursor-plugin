# SingleStore plugin for Cursor

Cursor plugin for [SingleStore](https://www.singlestore.com/): hosted MCP, schema exploration, guardrailed SQL, and a local Docker helper.

**Current scope:** setup, explore, query, write guardrails, SingleStore knowledge skill, local SingleStore Free via Docker.

> **Attention:** The code in this repository is intended for experimental use only and is not fully tested, documented, or supported by SingleStore. Visit the [SingleStore Forums](https://www.singlestore.com/forum/) to ask questions about this repository.

## Install

1. Install from the Cursor marketplace, or load locally—see [Local plugin load](#local-plugin-load-no-marketplace) (`~/.cursor/plugins/local/singlestore`).
2. Reload MCP if prompted. The plugin registers server **`singlestore`** at `https://mcp.singlestore.com/mcp` and signs in with OAuth. Complete the browser sign-in when Cursor prompts you.
3. **(Optional)** Open **Plugins → Configure** (when shown) and set **SINGLESTORE_ALLOW_WRITES** to `true` to allow DML/DDL through the local stdio `run_sql` guardrails. The default is read-only. Not needed for hosted Helios.

## Commands

| Command | Description |
| --- | --- |
| `singlestore-setup` | Verify OAuth sign-in, MCP health, and capability matrix (`/singlestore:setup`) |
| `singlestore-explore` | Summarize schema, shard keys, indexes (`/singlestore:explore`) |
| `singlestore-query` | Natural language → read-only SQL (`/singlestore:query`) |
| `singlestore-local` | Start SingleStore Free in Docker (`/singlestore:local`) |

## Skills

| Skill | Description |
| --- | --- |
| `singlestore-knowledge` | SingleStore fundamentals + tuning ([`reference.md`](skills/singlestore-knowledge/reference.md)). Use for architecture, keys, table types, compatibility, and performance. |
| `singlestore-cloud-deploy` | Deploy to SingleStore Helios: cluster creation (MCP `create_cluster`/API/Terraform/SDK), API key, app user + TLS, MySQL/local migration, app config ([`SKILL.md`](skills/singlestore-cloud-deploy/SKILL.md)). |
| `singlestore-integrations` | Drivers, ORMs, frameworks, and tools that work with SingleStore, with links to their official docs ([`SKILL.md`](skills/singlestore-integrations/SKILL.md)). |

Entry point: [`skills/singlestore-knowledge/SKILL.md`](skills/singlestore-knowledge/SKILL.md). Cursor discovers skills under the plugin `skills/` directory.

## MCP profiles

| Transport                          | Config                                         | Typical SQL path                                                                                                                  |
| ---------------------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Hosted Helios** (plugin default) | `mcp.json` → `https://mcp.singlestore.com/mcp` | Management tools (`list_clusters`, …); schema/query via `chat_with_query_tuning_agent` when Aura is enabled—not direct `run_sql`. |
| **Local stdio**                    | `uvx singlestore-mcp-server start`             | Direct `run_sql` (see fallback below).                                                                                            |

Commands **singlestore-setup**, **singlestore-explore**, and **singlestore-query** branch on which tools the connected server exposes.

The hosted MCP server is built around Helios clusters and needs a SingleStore account. It signs in with OAuth. It cannot reach a local Docker SingleStore instance. For that container, query from a terminal client (see [TROUBLESHOOTING.md](TROUBLESHOOTING.md)). If you ask the agent to run SQL against it in the terminal, that SQL bypasses the plugin's MCP guardrails, and SingleStore is not responsible for that path.

## Guardrails

- Local stdio MCP: read-only SQL by default; writes via `run_sql` require `SINGLESTORE_ALLOW_WRITES=true`.
- Hosted Helios: SQL runs through the read-only query tuning agent, so the flag does not apply. Its cluster and Flow tools (`create_cluster`, `suspend_cluster`, `resume_cluster`, `chat_with_flow_agent`) can change state and should be confirmed in chat first.
- Destructive statements (`DROP`, `TRUNCATE`, `ALTER ... DROP`, unbounded `DELETE`/`UPDATE`) are denied in read-only mode; with writes enabled they still require user confirmation via the MCP hook (`ask`).
- Hook enforcement applies only to SQL the plugin can see in the tool input, which means MCP `run_sql` (local stdio MCP).
- On **hosted Helios**, `chat_with_query_tuning_agent` receives a natural-language request and the SingleStore agent writes and runs the SQL server-side. The plugin hook cannot inspect that SQL, so `SINGLESTORE_ALLOW_WRITES` and the destructive-statement rules above do **not** apply to it. Read-only behavior there depends on the hosted service, which this plugin does not verify. Use local stdio MCP if you need the plugin's SQL guardrails enforced on every statement.

## Local MCP fallback

If hosted MCP is unreachable, use local stdio (documented in [TROUBLESHOOTING.md](TROUBLESHOOTING.md)). Use the server name `singlestore`: the guard recognizes the server by that name, by its `singlestore-mcp-server` launch command, or by the hosted `mcp.singlestore.com` URL, so a different name is still guarded, but `singlestore` is the expected setup.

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

Copy or sync this repository into Cursor’s **local plugins** directory so the plugin loads from a fixed install path (works when this repo is open or when your day-to-day workspace is a different project).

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
4. Confirm `/` shows `singlestore-setup`, `singlestore-explore`, etc.

After plugin changes in your dev clone, run the **rsync** (or pull + build) step again to refresh `~/.cursor/plugins/local/singlestore`.

### MCP authentication (local load)

The hosted server uses OAuth, so no API key is needed for MCP. Marketplace **Configure** may not appear until the plugin is published.

| Where | MCP config |
| --- | --- |
| **Plugin install** | Plugin [`mcp.json`](mcp.json) already uses OAuth (`CLIENT_ID` + scopes). Reload, then sign in when prompted. |
| **Any workspace** | User/workspace MCP settings with the same URL and `auth` block as plugin [`mcp.json`](mcp.json). |

Optional: set `SINGLESTORE_ALLOW_WRITES` in plugin **Configure** when available; for hook testing you can export `SINGLESTORE_ALLOW_WRITES=true` in the environment before launching Cursor.

Skills (e.g. `singlestore-knowledge`) live under [`skills/`](skills/); run `npm run validate` after changing commands, rules, or skills.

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
