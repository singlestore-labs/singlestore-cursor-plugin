---
name: singlestore-knowledge
description: >-
  SingleStore fundamentals and performance: architecture (aggregators, leaves, Helios
  clusters), shard/sort keys, rowstore vs columnstore, reference tables, indexes,
  projections, MySQL compatibility gaps, and query tuning (plans, profiles, skew,
  repartition/broadcast). Use for basic "how does SingleStore work?" questions and
  for DDL or slow-query advice—after live schema via MCP when the question is about
  the user's database.
---

# SingleStore knowledge (Cursor plugin)

## What this skill is for

**Foundational SingleStore concepts** and **performance/deep design** in one reference—not generic MySQL/Postgres intuition.

| Layer | Where |
| --- | --- |
| Short always-on idioms | Rules `singlestore-sql`, `singlestore-guardrails` |
| **This skill** | Architecture, table types, keys, indexes, compatibility, tuning |
| Live schema / SQL | **`singlestore-explore`**, **`singlestore-query`**, MCP |
| Official product docs | MCP **`search_knowledge_base`** |

## When to read `reference.md`

**Basics** (read the matching sections; no profile required):

- What aggregators vs leaves are on a Helios or self-managed **cluster**
- **SHARD KEY**, partitions, collocated joins, reference tables
- **Rowstore** vs **columnstore**, segments, **SORT KEY**
- Index types (skip-list, hash, multi-value JSON), projections (concept + cost)
- MySQL differences, unsupported `ALTER`, rename syntax, computed columns, collations

**Tuning** (prefer live **EXPLAIN** / **PROFILE** or agent output):

- Slow queries, OOM, queueing, skew, **Repartition** / **Broadcast**
- Debug/partial profiles, hints, engine variables (e.g. `enable_broadcast_left_join`)

Skip the full reference for pure **`SELECT 1`** / connectivity checks if rules + MCP are enough.

## Gather evidence (when the question is about *your* data)

| Need | Hosted Helios | Local stdio MCP |
| --- | --- | --- |
| Schema, keys | **`chat_with_query_tuning_agent`** or explore flow | **`run_sql`**: `SHOW CREATE TABLE`, `information_schema` |
| Plans | Query tuning agent + query text | **`EXPLAIN`**, **`PROFILE`** (read-only) |
| Docs only | **`search_knowledge_base`** | Same |

**Writes:** Read-only by default; DML/DDL via **`run_sql`** needs **`SINGLESTORE_ALLOW_WRITES=true`** and guardrails for destructive SQL.

## How to answer

1. **Concept questions** — Explain from **reference.md**; use simple examples; link to explore/query if they should verify on a cluster.
2. **Design / DDL** — Explicit **SHARD KEY** (and **SORT KEY** for columnstore) with reasoning; note projection/column-group costs.
3. **Performance** — Evidence first, then rewrite → session variables → schema; cite reference topics in the reply.

Full text: **[reference.md](./reference.md)** — Part 1 (through sort keys / indexes) is **fundamentals**; **Query Tuning Guidelines** onward is **performance**.
