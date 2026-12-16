---
name: singlestore-setup
description: Connect to SingleStore via hosted MCP (/singlestore:setup). Verify OAuth sign-in, select an organization, and report capabilities.
---

# /singlestore:setup — Connect and verify

1. Confirm MCP server **`singlestore`** is enabled and points to `https://mcp.singlestore.com/mcp` as configured in [`mcp.json`](../mcp.json). If it points elsewhere, tell the user the expected URL and stop here. Don't call any other MCP tool; offer the step 9 terminal fallback instead.
2. The hosted server uses OAuth, not an API key. If Cursor prompts for sign-in, have the user complete it in the browser.
3. **Verify the connection and list organizations.** Call **`list_organizations`** (no arguments). A successful response verifies the signed-in MCP session. On a 401 or repeated sign-in prompts, ask the user to re-authenticate `singlestore` in Cursor's MCP settings.
4. **Select an organization from that response.** Show each organization's **name** and **`organization_id`**.
   - **None:** stop and say the connection succeeded but no organizations are visible to the signed-in account.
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
   | Connection and organization selection | `list_organizations` |
   | Starter discovery and SQL | `get_onboarding_status`, `get_connection_info`, `execute_query` |
   | Helios control plane (need `organization_id`) | `list_projects`, `list_clusters`, `get_cluster`, `suspend_cluster`, `resume_cluster`, `get_audit_logs`, `get_usage` |
   | Docs / knowledge (need `organization_id`) | `list_knowledge_sources`, `search_knowledge_base`, `read_knowledge_document` |
   | Agents (need `organization_id` and org apps) | `chat_with_query_tuning_agent`, `chat_with_observability_agent`, `chat_with_flow_agent` |
   | Profiling upload | `get_profile_upload_url` |

7. **SQL smoke test.** First call **`get_onboarding_status`** with the selected `organization_id`. Check both `starter_clusters` and `dedicated_clusters` before deciding whether a cluster exists or which tier it belongs to. Do not rely on `list_clusters` alone.
   - **Discovery unavailable, failed, or incomplete:** say the target could not be verified. Skip the smoke test and continue to step 8.
   - **Both lists empty:** tell the user no SQL command is needed. Print the matrix in step 8 and stop without offering step 9.
   - **Clusters found:** confirm the target by name or ID across both lists. If the target is unclear or unmatched, ask the user to choose before proceeding. Never substitute another cluster.
     - **Target in `starter_clusters`:** call **`execute_query`** with the matched `cluster_id`, the selected `organization_id`, and `sql: "SELECT 1 AS ok"`. This checks the signed-in MCP session, not a separate app login. If the call fails or is unavailable, give the user the same statement for terminal `mysql` (step 9).
     - **Target in `dedicated_clusters`:** skip **`execute_query`** and tell the user to run `SELECT 1 AS ok;` with terminal `mysql` (step 9).
   - Continue to step 8 after either target path.
8. Print a **capability matrix**, and name the organization you used:

   | Capability | Hosted Helios |
   | --- | --- |
   | Organization picker | Required (`list_organizations`) |
   | Cluster list / suspend / resume | Yes, after an organization is chosen |
   | SQL execution | `execute_query`: one read-only `SELECT` on Starter; up to 100 rows |
   | Query tuning advice | `chat_with_query_tuning_agent` if Aura is enabled; not the SQL execution path |
   | Knowledge search | Yes |

9. **Terminal fallback.** When step 1 or 7 directs you here, share the [terminal `mysql` instructions](../TROUBLESHOOTING.md#run-sql-with-mysql-in-a-terminal). If the server URL is wrong or no target cluster was confirmed, show only the guide and stop. Do not call any MCP tool.
   Otherwise, invite the user to reply `"Connect mysql"` for a connection string and ready-to-run `mysql` command. On that reply, call **`get_connection_info`** only for the confirmed `organization_id` and `cluster_id`, and only if MCP is available and `singlestore` points to `https://mcp.singlestore.com/mcp`. Show the connection string and command.
