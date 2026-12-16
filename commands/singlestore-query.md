---
name: singlestore-query
description: Natural language to read-only SQL via MCP (/singlestore:query).
---

# /singlestore:query — Natural language SQL

1. Use the selected organization, or resolve it with **`list_organizations`**. If the target `cluster_id` is not already known for that organization, call **`get_onboarding_status`** with its `organization_id`. Match the target by name or ID across both `starter_clusters` and `dedicated_clusters`. Ask the user to choose if the target is ambiguous.
2. Interpret the question as **SingleStore SQL**. For shard/sort keys, rowstore vs columnstore, or tuning, read **`singlestore-knowledge`** (`skills/singlestore-knowledge/SKILL.md` and `reference.md` sections as needed) before finalizing recommendations.
3. Generate one read-only `SELECT`. Call **`execute_query`** only when the selected cluster is Starter: pass the selected `organization_id`, `cluster_id`, and `sql`, and pass `database` if specified. The tool returns at most 100 rows. If the selected cluster is dedicated (or any non-Starter tier), skip **`execute_query`** and go to step 4.
4. **Terminal fallback:** If the selected cluster is dedicated, `execute_query` fails or is unavailable, or the requested statement is not a `SELECT` (e.g. `SHOW` or `EXPLAIN`), give the user the same SQL and [instructions for running it with `mysql` in their terminal](../TROUBLESHOOTING.md#run-sql-with-mysql-in-a-terminal) against the same cluster and database. Report any tool error. When MCP is available, invite the user to reply `"Connect mysql"`; if they do, call **`get_connection_info`** for that cluster and show the connection string and the guide’s `mysql -p` command filled in with their connection details. Use `--ssl-mode=REQUIRED` for the no-bundle command and note that it encrypts without verifying the server certificate. Use the `VERIFY_CA` variant if they want certificate verification.
5. Summarize the rows returned by the tool or the output the user shares. If a result was truncated, say so.
6. For requested writes, use the terminal path; `execute_query` does not accept DML or DDL. Keep explicit confirmation for destructive or unbounded writes.
