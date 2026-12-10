---
name: singlestore-setup
description: Connect to SingleStore via hosted MCP (/singlestore:setup). Sign in with OAuth, ping MCP, pick an organization, then report capabilities.
---

# /singlestore:setup — Connect and verify

1. Confirm MCP server **`singlestore`** is enabled (`https://mcp.singlestore.com/mcp` in plugin [`mcp.json`](../mcp.json)). It uses OAuth, so no API key is needed. If Cursor shows the server as needing sign-in, have the user sign in through the browser prompt, or re-authenticate `singlestore` from Cursor's MCP settings.
2. **Health check.** Call **`ping`** only if this tool is available for the user. On auth failure (401, "unauthorized", or repeated sign-in prompts), ask the user to re-authenticate the `singlestore` server.
3. **Confirm the hosted server.** The plugin supports only the hosted Helios MCP server (`mcp.singlestore.com`). If `singlestore` points anywhere else, tell the user the plugin expects the hosted URL from [`mcp.json`](../mcp.json), skip further MCP calls, and use the terminal fallback in step 9 for SQL.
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
   | Starter discovery and SQL | `get_onboarding_status`, `get_connection_info`, `execute_query` |
   | Helios control plane (need `organization_id`) | `list_projects`, `list_clusters`, `get_cluster`, `suspend_cluster`, `resume_cluster`, `get_audit_logs`, `get_usage` |
   | Docs / knowledge (need `organization_id`) | `list_knowledge_sources`, `search_knowledge_base`, `read_knowledge_document` |
   | Agents (need `organization_id` and org apps) | `chat_with_query_tuning_agent`, `chat_with_observability_agent`, `chat_with_flow_agent` |
   | Profiling upload | `get_profile_upload_url` |

7. **SQL smoke test.** Confirm the target cluster. Run this only on a Starter cluster: take its `cluster_id` from `get_onboarding_status` and call **`execute_query`** with that ID, the selected `organization_id`, and `sql: "SELECT 1 AS ok"`. This checks the signed-in MCP session, not a separate app login. For any other cluster (for example, dedicated), do not execute it; tell the user to run `SELECT 1 AS ok;` with terminal `mysql` (step 9). If the Starter `execute_query` call fails or is unavailable, give the user that same statement (step 9).
8. Print a **capability matrix**, and name the organization you used:

   | Capability | Hosted Helios |
   | --- | --- |
   | Organization picker | Required (`list_organizations`) |
   | Cluster list / suspend / resume | Yes, after an organization is chosen |
   | SQL execution | `execute_query`: one read-only `SELECT` on Starter; up to 100 rows |
   | Query tuning advice | `chat_with_query_tuning_agent` if Aura is enabled; not the SQL execution path |
   | Knowledge search | Yes |

9. If hosted MCP or `execute_query` is unavailable or returns an error, give the user the [terminal `mysql` instructions](../TROUBLESHOOTING.md#run-sql-with-mysql-in-a-terminal) and tell them to reply `"Connect mysql"` if they want the connection string and `mysql` command. When the user sends `"Connect mysql"`, call **`get_connection_info`** for the target cluster (when MCP is available) and show the connection string and ready-to-run `mysql` command. The same guide covers MCP network and sign-in issues.
