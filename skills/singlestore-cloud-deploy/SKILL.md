---
name: singlestore-cloud-deploy
description: >-
  Use when a user wants to deploy SingleStore to the cloud, go to production, use SingleStore
  Helios, host a managed SingleStore service, create a Helios cluster, or migrate from a local
  SingleStore (Docker/Free/self-managed) or MySQL setup to SingleStore Helios.
license: MIT
metadata:
  author: SingleStore
  version: "0.1.0"
---

# Deploy to SingleStore Helios

Walks through deploying to **SingleStore Helios** (managed cloud): account, API key, cluster
creation, schema/data migration, verification, and app configuration. Follow the steps in order.

SingleStore has **no dedicated provisioning CLI** (unlike `clickhousectl`). Provisioning goes
through the **Management API** (`https://api.singlestore.com`), the **Terraform provider**, the
**Python SDK / Fusion SQL**, or the **Cloud Portal**. The hosted MCP server can list, inspect,
suspend and resume clusters but **cannot create them**.

## When to apply

- Deploy an application to production on SingleStore.
- Host SingleStore as a managed cloud service / create a Helios cluster.
- Migrate from local SingleStore (Docker Free, see `/singlestore:local`) or MySQL to Helios.
- Set up SingleStore Helios for the first time.

## Guardrails (always)

- Creating, resizing, suspending, or deleting clusters, and running DDL/DML, are **write
  operations**. Show the exact command or body and get **explicit user confirmation** first.
  Writes over MCP also require `SINGLESTORE_ALLOW_WRITES=true`.
- **Never** ask the user to paste API keys or passwords into chat. Keys live in **Cursor
  Plugins -> Configure** (`SINGLESTORE_MCP_API_KEY`) or a shell env var / secrets manager.
- Always confirm before `DROP`, `TRUNCATE`, `DELETE`/`UPDATE` without `WHERE`, or terminating a cluster.
- Do not use `0.0.0.0/0` firewall ranges for production; use the app's egress IPs or Private
  Link / Private Service Connect.
- Generated DDL must state **shard key, sort key (if any), and table type** (see rules and
  `singlestore-knowledge`).

## Step 1: Sign up for SingleStore Helios

Ask: **"Do you already have a SingleStore Cloud Portal account?"**

If not, explain:

> SingleStore Helios is a fully managed cloud service: no infrastructure to run, with HA,
> backups, upgrades, and elastic compute/storage separation included. A **Free Shared Edition**
> (shared cluster, 1 GB compressed storage, **not for production**) and trial credits are
> available to get started.

Sign up at <https://portal.singlestore.com> (email, Google, or GitHub). Wait for the user to
confirm they are in the portal before continuing.

Note the **edition/project**: clusters belong to a **project** (Standard, Enterprise, Premium,
Dedicated, or Shared). Production workloads should not run on the Shared edition.

## Step 2: Create a Management API key

Required for all provisioning (Management API, Terraform, Python SDK). It is the same key used by
the plugin's hosted MCP server.

In the Cloud Portal:

1. Select your **organization** in the navigation pane.
2. **Configuration -> API keys -> Active Keys -> Create API key**.
3. Give it a name (for example `deploy`) and an **expiration date**, then **Create**.
4. Copy the key immediately - it is **shown only once**.

Tell the user to store it outside chat, for example:

```bash
export S2_API_KEY='<paste-locally>'   # or load from a secrets manager
```

Recommended hardening: **Configuration -> API Keys -> Security -> Only allow access from
specified IP addresses** (default is "allow from anywhere"). Keys are per organization and can
be revoked from the same page.

Verify the key (read-only):

```bash
curl -s https://api.singlestore.com/v2/projects \
  -H "Authorization: Bearer $S2_API_KEY" -H 'accept: application/json'
```

Or, with the plugin's MCP server enabled, call **`ping`** then **`list_projects`** /
**`list_clusters`**. See `/singlestore:setup`.

## Step 3: Create a cluster

Provisioning is a **mutating** operation - confirm with the user first. Gather:

| Input | How to get it |
| --- | --- |
| Project ID | MCP `list_projects` or `GET /v2/projects` |
| Cloud + region | `GET /v2/regions` (provider `AWS`/`GCP`/`Azure`, region code e.g. `us-west-2`) or Fusion `SHOW REGIONS` |
| Size | `S-00` (2 vCPU/16 GB), `S-0` (4/32), `S-1` (8/64), `S-2` (16/128), larger for prod. See [sizing guidelines](https://docs.singlestore.com/cloud/getting-started-with-singlestore-helios/singlestore-helios-sizing-guidelines/) |
| Deployment type | `PRODUCTION` (default) or `NON-PRODUCTION` |
| Firewall ranges | CIDRs allowed to connect (an empty list blocks all inbound) |
| Auto-suspend | Off by default for standard users; `IDLE` or `SCHEDULED` saves cost for dev/test |

> Sizing note: S-00 to S-2 suit dev/test and low-concurrency work. Size production from the
> **working set** (it must fit the persistent cache), ingest rate, latency SLA, and concurrency.

A cluster = **workspace group + workspace** created together. One group holds up to five
workspaces and shares one admin password and firewall.

### Option A: Management API (curl)

`POST /v2/clusters` creates the group and workspace in one call. Required body fields are `name`
and `projectID`; the admin password is generated and returned if omitted.

```bash
curl -s -X POST https://api.singlestore.com/v2/clusters \
  -H "Authorization: Bearer $S2_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{
    "name": "my-app-prod",
    "projectID": "<project-id>",
    "provider": "AWS",
    "region": "us-west-2",
    "sizeConfig": { "size": "S-1" },
    "deploymentType": "PRODUCTION",
    "firewallRanges": ["203.0.113.10/32"],
    "autoSuspend": { "suspendType": "DISABLED" }
  }'
```

Response: `clusterID`, `groupID`, and `adminPassword` (only if generated). **The password is shown
once** - tell the user to save it to a secrets manager, never echo it into chat or commit it.

Poll until ready (`state`: `PENDING` -> `ACTIVE`; also `SUSPENDED`, `FAILED`, `TERMINATED`):

```bash
curl -s "https://api.singlestore.com/v2/clusters/<cluster-id>" \
  -H "Authorization: Bearer $S2_API_KEY" | jq '{state, endpoint}'
```

Verify field names against the live
[Management API reference](https://docs.singlestore.com/cloud/reference/management-api/reference.md)
before running; the schema evolves.

### Option B: Terraform (best for repeatable prod)

Provider `singlestore-labs/singlestoredb` (set `SINGLESTOREDB_API_KEY` in the environment).

```hcl
resource "singlestoredb_workspace_group" "prod" {
  name            = "my-app-prod"
  region_id       = "<explicit-region-id>"   # prefer explicit IDs in prod
  firewall_ranges = ["203.0.113.10/32"]      # never 0.0.0.0/0 in prod
}

resource "singlestoredb_workspace" "prod" {
  name               = "my-app-prod-ws"
  workspace_group_id = singlestoredb_workspace_group.prod.id
  size               = "S-1"
  suspended          = false
}

output "endpoint"       { value = singlestoredb_workspace.prod.endpoint }
output "admin_password" {
  value     = singlestoredb_workspace_group.prod.admin_password
  sensitive = true
}
```

Docs: <https://docs.singlestore.com/cloud/user-and-cluster-administration/manage-singlestore-helios-using-terraform/>

### Option C: Python SDK / Fusion SQL

```bash
pip install singlestoredb
export SINGLESTOREDB_MANAGEMENT_TOKEN='<paste-locally>'
```

```python
import singlestoredb as s2
manager = s2.manage_workspaces()
group = manager.create_workspace_group(
    name="my-app-prod", region="<region-id>", firewall_ranges=["203.0.113.10/32"])
ws = group.create_workspace(name="my-app-prod-ws", size="S-1", wait_on_active=True)
```

Fusion SQL equivalents: `SHOW REGIONS`, `CREATE WORKSPACE GROUP 'g' IN REGION '...' WITH FIREWALL RANGES '...'`,
`CREATE WORKSPACE 'w' IN GROUP 'g' WITH SIZE 'S-1' WAIT ON ACTIVE`.

### Option D: Cloud Portal

**Clusters -> Create cluster**: pick project, cloud/region, size, firewall, then save the
generated admin password.

## Step 4: Create the application user and TLS

Do this once, **connected as `admin`** (see Step 6 for connection details).

- Download `singlestore_bundle.pem` from **Clusters -> Connect -> CLI Client -> TLS/SSL
  Certificate** (works for all your clusters; re-download if verification fails).
- **Do not run the app as `admin`.** Create a least-privilege service user (new users have no
  privileges). Use roles/groups for production - see
  [RBAC at database level](https://docs.singlestore.com/cloud/security/administration/role-based-access-control-rbac-at-database-level/):

```sql
-- Simple form
CREATE USER 'app_user'@'%' IDENTIFIED BY '<strong-password>';
GRANT SELECT, INSERT, UPDATE, DELETE ON myapp.* TO 'app_user'@'%';
ALTER USER 'app_user'@'%' REQUIRE SSL;   -- reject plaintext connections
```

- Keep DDL (schema owner) and DML (service account) users separate. `GRANT` cannot create users.
- Prefer one DB user per person for humans; `admin` is not always available to all org members.

## Step 5: Migrate schema and data

### From local SingleStore (Docker Free)

1. Export DDL from local with `SHOW CREATE TABLE` / `SHOW DATABASES` (terminal client; chat SQL
   is not supported against the Docker container - see `/singlestore:local`).
2. Review each table: explicit **SHARD KEY**, **SORT KEY** for columnstore, correct
   **ROWSTORE/COLUMNSTORE** (`singlestore-knowledge`).
3. Apply to Helios in dependency order (reference tables and base tables before views,
   procedures, pipelines). Use `mysql`/`singlestore` client with TLS:

```bash
singlestore -h <endpoint> -P 3306 -u admin -p \
  --ssl-ca=./singlestore_bundle.pem --ssl-mode=VERIFY_CA \
  --default-auth=mysql_native_password < schema.sql
```

4. Users, roles, and groups are **not** part of database exports - recreate them (Step 4).
5. Bulk data: `LOAD DATA` / **pipelines** from S3, GCS, Azure Blob, or Kafka, or Stage uploads.

### From MySQL

- **Recommended: SingleStore Flow** (no-code schema conversion, parallel large-table load, and
  ongoing CDC). Sources include MySQL, PostgreSQL, SQL Server, Oracle, Snowflake. Docs:
  <https://docs.singlestore.com/cloud/load-data/load-data-with-singlestore-flow/>
- Legacy CDC-in pipelines are **deprecated** - do not start new ones.
- Fallback: `mysqldump`, then fix before loading:
  - Collation errors (`utf8mb4_0900_ai_ci`) -> use `utf8_general_ci` / supported collation.
  - Every table needs a **primary key** or explicit **SHARD KEY** (or be a reference table).
  - Remove unsupported MySQL features (see *Unsupported MySQL Features* docs).
  - Expect slower first load: each new table schema is code-generated once.

## Step 6: Verify the deployment

Connection endpoint: **Clusters -> Connect -> CLI Client -> SingleStore Endpoints** (looks like
`svc-<id>-dml.<region>.svc.singlestore.com`).

```bash
singlestore -h <endpoint> -P 3306 -u admin -p \
  --ssl-ca=./singlestore_bundle.pem --ssl-mode=VERIFY_CA -e "SHOW DATABASES; SELECT 1"
```

Then check objects (read-only):

```sql
SHOW TABLES;
SHOW CREATE TABLE <table>;   -- confirm SHARD KEY / SORT KEY / table type
```

With MCP: `get_cluster` for state/endpoint; hosted MCP has no `run_sql`, so use
`chat_with_query_tuning_agent` for read-only schema checks, or the stdio MCP `run_sql`.

Run a representative query and `EXPLAIN` it; use `singlestore-knowledge` for tuning.

## Step 7: Update application config

Provide (never hard-code the password):

- **Host**: cluster endpoint
- **Port**: `3306` (MySQL protocol); Data API over HTTPS also available
- **User**: the app user from Step 4 (not `admin`)
- **Password**: from env var / secrets manager
- **TLS**: enabled, verify with `singlestore_bundle.pem`

Python (`singlestoredb`):

```python
import os, singlestoredb as s2
conn = s2.connect(
    host=os.environ["S2_HOST"], port=3306,
    user=os.environ["S2_USER"], password=os.environ["S2_PASSWORD"],
    database="myapp", ssl_ca="singlestore_bundle.pem",
)
```

Node.js (`mysql2`, MySQL wire-compatible):

```js
import mysql from "mysql2/promise";
import fs from "node:fs";
const pool = mysql.createPool({
  host: process.env.S2_HOST, port: 3306,
  user: process.env.S2_USER, password: process.env.S2_PASSWORD,
  database: "myapp", ssl: { ca: fs.readFileSync("singlestore_bundle.pem") },
});
```

Go (`go-sql-driver/mysql`):

```go
dsn := fmt.Sprintf("%s:%s@tcp(%s:3306)/myapp?tls=singlestore",
    os.Getenv("S2_USER"), os.Getenv("S2_PASSWORD"), os.Getenv("S2_HOST"))
// register: mysql.RegisterTLSConfig("singlestore", &tls.Config{RootCAs: pool})
```

Java: the **SingleStore JDBC driver** (`jdbc:singlestore://<host>:3306/myapp`). Other native
drivers: ODBC. Any MySQL-compatible driver also works.

## After go-live

- Restrict firewall ranges; consider **Private Link / Private Service Connect** for private networking.
- Set auto-suspend only for non-prod; keep prod always-on or scheduled deliberately.
- Enable **SmartDR** for cross-region disaster recovery, and review backup retention.
- Rotate the API key before expiry; revoke unused keys.
- To tear down, `DELETE /v2/clusters/<id>` or `DROP WORKSPACE` **terminates the cluster and
  detaches databases** - require explicit user confirmation.

## References

- Management API: <https://docs.singlestore.com/cloud/reference/management-api/>
- Connect to SingleStore: <https://docs.singlestore.com/cloud/connect-to-singlestore/>
- Endpoints and TLS: <https://docs.singlestore.com/cloud/connect-to-singlestore/singlestore-helios-endpoints/>
- Migrating from MySQL: <https://docs.singlestore.com/cloud/developer-resources/transition-from-mysql-to-singlestore-helios/>
- Pricing: <https://www.singlestore.com/cloud-pricing/>
- Knowledge search via MCP: **`search_knowledge_base`**
