---
name: singlestore-setup
description: Connect to SingleStore via hosted MCP (/singlestore:setup). Sign in with OAuth, ping MCP, and report available capabilities.
---

# /singlestore:setup — Connect and verify

1. Confirm MCP server **`singlestore`** is enabled (`https://mcp.singlestore.com/mcp` in plugin [`mcp.json`](../mcp.json)). It uses OAuth, so no API key is needed. If Cursor shows the server as needing sign-in, have the user sign in through the browser prompt, or re-authenticate `singlestore` from Cursor's MCP settings.
2. Call **`ping`**. On auth failure (401, "unauthorized", or repeated sign-in prompts), ask the user to re-authenticate the `singlestore` server and confirm their SingleStore account has access to the target project. Do not ask the user to paste any key or token in chat.
3. Prove management access with tools that exist on the connected server (hosted Helios typically includes):
   - **`list_projects`**
   - **`list_clusters`**
   - **`get_cluster`** (optional smoke test with one `cluster_id`)
4. **Detect MCP profile** by inspecting available tools:
   - **Hosted Helios** (`mcp.singlestore.com`): management, knowledge, and agent tools (see step 5). Usually **no** direct **`run_sql`**.
   - **Local stdio** (`uvx singlestore-mcp-server start`): includes **`run_sql`**, cluster/org helpers, notebooks, etc. per [MCP server docs](https://docs.singlestore.com/cloud/ai/singlestore-mcp-server/).
5. **Hosted tool inventory** (use what is present; do not assume every org has every agent app):

   Before relying on a tool below, confirm it is **enabled for the connected MCP server** in Cursor (**Settings → MCP** → `singlestore` → tools). Only call tools that appear there; a duplicate or disabled server can hide tools or surface a different profile.

   | Area | Tools |
   | --- | --- |
   | Health | `ping` |
   | Helios control plane | `list_projects`, `list_clusters`, `get_cluster`, `suspend_cluster`, `resume_cluster`, `get_audit_logs`, `get_usage` |
   | Docs / knowledge | `list_knowledge_sources`, `search_knowledge_base`, `read_knowledge_document` |
   | Agents (require org apps) | `chat_with_query_tuning_agent`, `chat_with_observability_agent`, `chat_with_flow_agent` |
   | Profiling upload | `get_profile_upload_url` |

6. **SQL smoke test** (pick the first path that works):
   - **Stdio MCP:** **`run_sql`** with `SELECT 1` or `SHOW DATABASES`.
   - **Hosted MCP:** ask **`chat_with_query_tuning_agent`** for a read-only schema or `SHOW DATABASES` on a named cluster/database. If the agent returns an error about missing Aura / Query Tuning app, say so and recommend stdio fallback or enabling the app in the portal.
7. Print a **capability matrix** for the **detected profile**:

   | Capability | Hosted Helios (typical) | Local stdio MCP |
   | --- | --- | --- |
   | Cluster list / suspend / resume | Yes | Varies |
   | Direct `run_sql` | Usually no | Yes |
   | Schema via query tuning agent | If Aura app enabled | Via `run_sql` |
   | Knowledge search | Yes | Varies |

8. If hosted MCP fails (network, auth, timeout), document **fallback**: `uvx singlestore-mcp-server start` (OAuth or API key), per [SingleStore MCP docs](https://docs.singlestore.com/cloud/ai/singlestore-mcp-server/).
