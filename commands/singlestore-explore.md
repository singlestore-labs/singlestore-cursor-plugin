---
name: singlestore-explore
description: Summarize database schema with shard keys, sort keys, and indexes (/singlestore:explore).
---

# /singlestore:explore — Schema summary

1. If connection status is unknown, run **singlestore-setup** first (OAuth sign-in, **`ping`**, organization selection).
2. Ask which **cluster** and **database** to explore if not specified. Use **`get_onboarding_status`** to find Starter clusters and their databases; use **`list_clusters`** / **`get_cluster`** for dedicated cluster metadata. If the cluster is suspended, confirm before calling **`resume_cluster`**.
3. **Introspect the schema:**

   - On Starter, call **`execute_query`** with `organization_id`, `cluster_id`, and one read-only `SELECT` per call. For example: `SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() ORDER BY table_name`. Filter column and index queries by table when needed; the tool returns at most 100 rows per call.
   - If the tool fails or is unavailable, the target isn't Starter, or you need `SHOW CREATE TABLE` / `SHOW INDEX` for exact keys and storage details, give the user those statements to [run with `mysql` in their terminal](../TROUBLESHOOTING.md#run-sql-with-mysql-in-a-terminal), and tell them to reply `"Connect mysql"` if they want the connection string and `mysql` command. When the user sends `"Connect mysql"`, call **`get_connection_info`** for the target cluster and show the connection string and ready-to-run `mysql` command. Use the output they share to finish the summary.

4. Produce a concise markdown summary grouped by table: inferred purpose, keys, store type, notable indexes.
5. Flag tables missing **shard keys** on distributed workloads or obvious skew risks. When explaining shard/sort keys or table types, use the **`singlestore-knowledge`** skill for accurate SingleStore terminology and tradeoffs.
6. Stay read-only; no DDL/DML unless the user confirmed.
7. Do **not** use **`search_knowledge_base`** as a substitute for live schema; it is for SingleStore documentation, not the user’s database.
