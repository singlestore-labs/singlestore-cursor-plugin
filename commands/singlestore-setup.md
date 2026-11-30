---
name: singlestore-setup
description: Connect to SingleStore via hosted MCP (/singlestore:setup). Sign in with OAuth, ping MCP, pick an organization, then report capabilities.
---

# /singlestore:setup — Connect and verify

1. Confirm MCP server **`singlestore`** is enabled (`https://mcp.singlestore.com/mcp` in plugin [`mcp.json`](../mcp.json)). It uses OAuth, so no API key is needed. If Cursor shows the server as needing sign-in, have the user sign in through the browser prompt, or re-authenticate `singlestore` from Cursor's MCP settings.
2. **Health check.** Call **`ping`**. On auth failure (401, "unauthorized", or repeated sign-in prompts), ask the user to re-authenticate the `singlestore` server. Do not ask the user to paste any key or token in chat. Stop here if `ping` fails.
3. **Detect MCP profile** by inspecting available tools:
   - **Hosted Helios** (`mcp.singlestore.com`): management, knowledge, and agent tools (see step 6). Usually **no** direct **`run_sql`**. Continue at step 4.
   - **Local stdio** (`uvx singlestore-mcp-server start`): includes **`run_sql`**, cluster/org helpers, notebooks, etc. per [MCP server docs](https://docs.singlestore.com/cloud/ai/singlestore-mcp-server/). Skip the organization picker and continue at step 7.
4. **List organizations.** Call **`list_organizations`** (no arguments). Show each organization's **name** and **`organization_id`**.
   - **None:** stop and say the signed-in account has no organizations.
   - **One:** use it, and say which organization you are using.
   - **More than one:** stop and ask the user to pick one by name. Do not call **`list_projects`**, **`list_clusters`**, or any other organization-scoped tool until they choose. If they already named an organization in this chat, use that one.
5. **Prove management access** for the chosen **`organization_id`** (hosted tools require it):
   - **`list_projects`** with that `organization_id`.
   - **`list_clusters`** with that `organization_id`. Summarize name, state, region, and size. Do not dump every field.
   - **`get_cluster`** is optional: one `cluster_id` from the list, plus the same `organization_id`.
6. **Hosted tool inventory** (use what is present; do not assume every org has every agent app):

   Before relying on a tool below, confirm it is **enabled for the connected MCP server** in Cursor (**Settings → MCP** → `singlestore` → tools). Only call tools that appear there. Pass the chosen **`organization_id`** to every tool that requires it.

   | Area | Tools |
   | --- | --- |
   | Health | `ping` |
   | Organization | `list_organizations` |
   | Helios control plane (need `organization_id`) | `list_projects`, `list_clusters`, `get_cluster`, `suspend_cluster`, `resume_cluster`, `get_audit_logs`, `get_usage` |
   | Docs / knowledge (need `organization_id`) | `list_knowledge_sources`, `search_knowledge_base`, `read_knowledge_document` |
   | Agents (need `organization_id` and org apps) | `chat_with_query_tuning_agent`, `chat_with_observability_agent`, `chat_with_flow_agent` |
   | Profiling upload | `get_profile_upload_url` |

7. **SQL smoke test** (pick the first path that works). On hosted MCP, use the chosen **`organization_id`**. If the user has not named a cluster, ask which one before calling the agent.
   - **Stdio MCP:** **`run_sql`** with `SELECT 1` or `SHOW DATABASES`.
   - **Hosted MCP:** ask **`chat_with_query_tuning_agent`** for a read-only schema or `SHOW DATABASES` on a named cluster/database. If the agent returns an error about missing Aura / Query Tuning app, say so and recommend stdio fallback or enabling the app in the portal.
8. Print a **capability matrix** for the **detected profile**, and name the organization you used:

   | Capability | Hosted Helios (typical) | Local stdio MCP |
   | --- | --- | --- |
   | Organization picker | Required (`list_organizations`) | Varies |
   | Cluster list / suspend / resume | Yes, after an organization is chosen | Varies |
   | Direct `run_sql` | Usually no | Yes |
   | Schema via query tuning agent | If Aura app enabled | Via `run_sql` |
   | Knowledge search | Yes | Varies |

9. If hosted MCP fails (network, auth, timeout), document **fallback**: `uvx singlestore-mcp-server start` (OAuth or API key), per [SingleStore MCP docs](https://docs.singlestore.com/cloud/ai/singlestore-mcp-server/).
