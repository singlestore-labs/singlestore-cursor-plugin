---
name: singlestore-explore
description: Summarize database schema with shard keys, sort keys, and indexes (/singlestore:explore).
---

# /singlestore:explore — Schema summary

1. If connection status is unknown, run **singlestore-setup** first (OAuth sign-in, **`ping`**, profile detection).
2. Ask which **cluster** and **database** to explore if not specified. Use **`list_clusters`** / **`get_cluster`** for Helios cluster metadata (name, state, region, endpoint). **`resume_cluster`** first if the cluster is **SUSPENDED**.
3. Choose a **schema introspection path** based on available MCP tools:

   ### Path A — Hosted Helios (default plugin MCP)

   - Prefer **`chat_with_query_tuning_agent`** with a clear read-only request, for example:
     - List databases (`SHOW DATABASES` or equivalent).
     - For the chosen database: tables, columns, **shard keys**, **sort keys**, rowstore vs columnstore, indexes (including vector/full-text).
     - Use only read-only SQL; the agent must not execute DDL/DML.
   - Include **cluster name or `cluster_id`** and **database name** in the agent message.
   - If the agent errors (e.g. Aura Query Tuning app not installed), report that and switch to Path B or ask the user to enable the app.

   ### Path B — Local stdio MCP (`uvx singlestore-mcp-server start`)

   - Use **`run_sql`** against `information_schema` and/or **`SHOW CREATE TABLE`**, **`SHOW INDEX`**, etc.
   - Pass the correct cluster/database parameters required by the tool.

4. Produce a concise markdown summary grouped by table: inferred purpose, keys, store type, notable indexes.
5. Flag tables missing **shard keys** on distributed workloads or obvious skew risks (apply plugin SQL rules). When explaining shard/sort keys or table types, use the **`singlestore-knowledge`** skill for accurate SingleStore terminology and tradeoffs.
6. Stay read-only; no DDL/DML unless the user confirmed. On local stdio MCP, writes also require `SINGLESTORE_ALLOW_WRITES=true`. On hosted Helios the flag does not apply.
7. Do **not** use **`search_knowledge_base`** as a substitute for live schema; it is for SingleStore documentation, not the user’s database.
