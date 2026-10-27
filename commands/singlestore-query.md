---
name: singlestore-query
description: Natural language to read-only SQL via MCP (/singlestore:query).
---

# /singlestore:query — Natural language SQL

1. Confirm MCP **`singlestore`** is connected (**singlestore-setup** if needed). Note whether the server is **hosted Helios** or **local stdio** (see setup step 5).
2. Interpret the question as **SingleStore SQL** (shard/sort keys, rowstore/columnstore); follow plugin SQL rules. For SingleStore concepts, physical design, or tuning, read **`singlestore-knowledge`** (`skills/singlestore-knowledge/SKILL.md` and `reference.md` sections as needed) before finalizing recommendations.
3. Generate SQL that is **read-only** when possible (`SELECT`, `SHOW`, `EXPLAIN`, `DESCRIBE`).
4. **Execute** using the path that matches the MCP profile:

   | Profile | How to run |
   | --- | --- |
   | **Hosted Helios** | **`chat_with_query_tuning_agent`**: send the question + SQL intent, cluster/database context, and ask for read-only execution or plan analysis. For slow queries / plans, same agent or **`chat_with_observability_agent`** for cluster-level issues. |
   | **Local stdio** | **`run_sql`** with cluster/database parameters. |

5. Summarize results; truncate wide result sets and offer to refine the query.
6. **Writes** (`INSERT`/`UPDATE`/`DELETE`/DDL):
   - Require **`SINGLESTORE_ALLOW_WRITES=true`** (plugin Configure) for **`run_sql`** on stdio MCP.
   - Hosted agents are read-only for DDL/DML by design; do not ask agents to mutate data.
   - Require explicit user confirmation for destructive or unbounded writes.
7. If a **guardrail hook** denies **`run_sql`**, explain read-only mode and how to enable writes safely.
8. If hosted agents are unavailable (missing Aura app), recommend **stdio MCP** or enabling Query Tuning in the portal.
