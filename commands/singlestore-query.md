---
name: singlestore-query
description: Natural language to read-only SQL via MCP (/singlestore:query).
---

# /singlestore:query — Natural language SQL

1. Identify the target cluster and database. For hosted MCP, use the selected `organization_id` and the Starter `cluster_id` from `get_onboarding_status`. If MCP is unavailable, use the terminal fallback below.
2. Interpret the question as **SingleStore SQL**. For shard/sort keys, rowstore vs columnstore, or tuning, read **`singlestore-knowledge`** (`skills/singlestore-knowledge/SKILL.md` and `reference.md` sections as needed) before finalizing recommendations.
3. Generate read-only SQL for the question. On Starter, call **`execute_query`** with `organization_id`, `cluster_id`, and `sql`: one read-only `SELECT` on the Starter database. At most 100 rows are returned.
4. **Terminal fallback:** If `execute_query` fails, is unavailable, or doesn't support the cluster or SQL (e.g. dedicated clusters, `SHOW`, or `EXPLAIN`), give the user the SQL and [instructions for running it with `mysql` in their terminal](../TROUBLESHOOTING.md#run-sql-with-mysql-in-a-terminal). Report the error if there was one, and tell them to reply `"Connect mysql"` if they want the connection string and `mysql` command. When the user sends `"Connect mysql"`, call **`get_connection_info`** for the target cluster and show the connection string and ready-to-run `mysql` command.
5. Summarize the rows returned by the tool or the output the user shares. If a result was truncated, say so.
6. For requested writes, use the terminal path; `execute_query` does not accept DML or DDL. Keep explicit confirmation for destructive or unbounded writes.
