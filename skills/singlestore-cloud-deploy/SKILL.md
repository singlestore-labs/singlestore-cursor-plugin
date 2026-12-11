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

Start with the user's goal. Use only the section that answers their request and any prerequisites
they still need. For “how do I …?” questions, explain the steps without carrying them out.
Walk through the full deployment only if the user asks for end-to-end setup; skip work already done.

For “How do I deploy from the portal?”, go directly to [Cloud Portal](#option-e-cloud-portal).
If they only want the [portal link](https://portal.singlestore.com), give them the link and stop.

SingleStore has no dedicated provisioning CLI. Provisioning goes through the hosted **MCP
`create_cluster` tool**, the **Management API** (`https://api.singlestore.com`), the **Terraform
provider**, the **Python SDK / Fusion SQL**, or the **Cloud Portal**.

Terminology: Management API v2 calls the deployable unit a **cluster** (it replaces the older
"workspace" + "workspace group" pair). Older docs, SDK versions, and Fusion commands still use
the workspace names.

## When to apply

- Deploy an application to production on SingleStore.
- Host SingleStore as a managed cloud service / create a Helios cluster.
- Migrate from local SingleStore (Docker Free, see `/singlestore:local`) or MySQL to Helios.
- Set up SingleStore Helios for the first time.

## Guardrails (always)

- Creating, resizing, suspending, or deleting clusters, and running DDL/DML, are **write
  operations**. Show the exact command, tool call, or request body and get **explicit user
  confirmation** first.
- For SQL on Starter, use `execute_query` for one read-only `SELECT` at a time (up to 100 rows).
  If it fails, is unavailable, or doesn't support the cluster or statement, give the user the SQL
  to [run with `mysql` in their terminal](../../TROUBLESHOOTING.md#run-sql-with-mysql-in-a-terminal).
  Use `chat_with_query_tuning_agent` only for tuning advice, not SQL execution.
- **Never** ask the user to paste API keys or passwords into chat. Store the Management API key in
  a shell env var or secrets manager (see Step 2).
- Always confirm before `DROP`, `TRUNCATE`, `DELETE`/`UPDATE` without `WHERE`, or terminating a cluster.
- Do not use `0.0.0.0/0` firewall ranges for production; use the app's egress IPs or Private
  Link / Private Service Connect.
- Generated DDL must state **shard key, sort key (if any), and table type** (see `singlestore-knowledge`).

## Step 1: Sign up for SingleStore Helios

For account setup, ask whether the user already has a SingleStore Cloud Portal account if that
isn't known.

If not, explain:

> SingleStore Helios is a fully managed cloud service: no infrastructure to run, with HA,
> backups, upgrades, and elastic compute/storage separation included. A **Free Shared Edition**
> (shared cluster, 1 GB compressed storage, **not for production**) and trial credits are
> available to get started.

Sign up at <https://portal.singlestore.com>. If helping with a live deployment that requires a
new account, continue once the user has signed in.

Note the **edition/project**: clusters belong to a **project** (editions: **Shared**, **Standard**,
**Enterprise**). Production workloads should not run on the Shared edition.

**Shared edition limits** (Steps 3-5 below mostly do not apply to it):

- AWS `us-east-1` only; size is not configurable.
- One database per cluster; `CREATE DATABASE` / `DROP DATABASE` are disabled; 10 tables max.
- No rowstore tables, no reference tables, no CDC-in pipelines, no automated backups.
- No firewall configuration, Private Link, SSO, or audit logs.
- To move to Standard/Enterprise, back up the database and restore it there.

## Step 2: Create a Management API key

Required for the Management API, Terraform, and the Python SDK. Skip this step if you only use the
Cloud Portal or the MCP `create_cluster` tool: the plugin's hosted MCP server signs in with
OAuth and never uses this key.

In the Cloud Portal:

1. Select your **organization** in the navigation pane.
2. **Configuration -> API keys -> Active Keys -> Create API key**.
3. Give it a name (for example `deploy`) and an **expiration date**, then **Create**.
4. Copy the key immediately - it is **shown only once**.

Tell the user to store it outside chat. Each tool reads a different variable:

| Tool | Environment variable |
| --- | --- |
| `curl` examples below | `S2_API_KEY` (skill-local name) |
| Terraform provider | `SINGLESTOREDB_API_KEY` |
| Python SDK | `SINGLESTOREDB_MANAGEMENT_TOKEN` |

```bash
export S2_API_KEY='<paste-locally>'   # or load from a secrets manager
```

**Paste the key locally, never into chat.** Run the export line above yourself in your own
terminal (or load it from a secrets manager) and replace the placeholder there. Do not store the
key in Cursor plugin settings or in any file in the repo. The agent should use `$S2_API_KEY` (or
the matching variable) in commands but never ask you to type the key into the conversation.

Recommended hardening: **Configuration -> API Keys -> Security -> Only allow access from
specified IP addresses** (default is "allow from anywhere"). Keys are per organization and can
be revoked from the same page.

Verify the key (read-only):

```bash
curl -s https://api.singlestore.com/v2/projects \
  -H "Authorization: Bearer $S2_API_KEY" -H 'accept: application/json'
```

For hosted MCP, call **`list_organizations`** to verify the OAuth session, then use
**`list_projects`** or **`list_clusters`** for the selected organization. These calls do not
test the Management API key. See `/singlestore:setup`.

## Step 3: Create a cluster

When provisioning on the user's behalf, confirm before creating the cluster. Gather only the
inputs needed for the chosen method and edition:

| Input | How to get it |
| --- | --- |
| Project | MCP `list_projects`, `GET /v2/projects` (ID), or Terraform `singlestoredb_projects` data source (name) |
| Cloud + region | MCP `list_regions` or `GET /v2/regions`. Use provider `AWS`/`GCP`/`Azure` and the **region code** (`regionName` in the API, for example `us-west-2`), not the display name |
| Size | `S-00`, `S-0`, `S-1`, `S-2`, ... larger for prod (the sizing page lists S-4 at 32 vCPU / 256 GB). See [sizing guidelines](https://docs.singlestore.com/cloud/getting-started-with-singlestore-helios/singlestore-helios-sizing-guidelines/) |
| Deployment type | `PRODUCTION` (default) or `NON-PRODUCTION` |
| Firewall ranges | CIDRs allowed to connect. An empty list **blocks all inbound** on the v2 cluster API (`/v2/clusters`, `singlestoredb_cluster`, `manage_clusters()`, `CREATE CLUSTER`) |
| Auto-suspend | Disabled by default for standard users (trial users default to `IDLE` after 20 minutes; `SCHEDULED` is not available on trial). `IDLE` or `SCHEDULED` saves cost for dev/test |

> Sizing note: S-00 to S-2 suit dev/test and low-concurrency work. Size production from the
> **working set** (it must fit the persistent cache), ingest rate, latency SLA, and concurrency.

A cluster in the API is a **workspace group + workspace created together**. One group holds up
to five clusters and shares one admin password and firewall.

### Option A: Hosted MCP `create_cluster`

Works with the plugin's `singlestore` server (OAuth, no API key). Steps:

1. `list_organizations` -> `organization_id`; `list_regions` -> `provider` and `provider_region`.
2. Call `create_cluster` with `type`:
   - **Starter**: free Shared edition. Needs `name`, `database_name`, and a region. An
     organization has at most one Starter; if one exists it is returned instead.
   - **Standard** / **Enterprise**: needs `name`, `size`, and either `cluster_group_id` (existing
     group) or `group_name` plus a region (new group). These spend credits or money; the user
     approves the price in a form before anything is created.
3. A new cluster group starts with a random admin password and **accepts no IP addresses**. Add
   firewall ranges and reset or retrieve the admin password in the Cloud Portal (or via the
   Management API) before connecting.
4. Track progress with `get_onboarding_status` / `get_cluster`, and get connection details with
   `get_connection_info` (returns a connection string with a `<password>` placeholder).

### Option B: Management API (curl)

`POST /v2/clusters` creates the group and cluster in one call. Required body fields are `name`
and `projectID`, but always send `provider`, `region`, `sizeConfig`, and `firewallRanges`
explicitly (the API rejects a null `firewallRanges`; use `[]` to deny all inbound).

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

Response: `clusterID`, `groupID`, and `adminPassword`. The admin password is **always generated
by the API** (a password supplied in the request is ignored) and **shown once** - tell the user to
save it to a secrets manager, never echo it into chat or commit it.

Poll until ready (`state`: `PENDING` -> `ACTIVE`; also `SUSPENDED`, `FAILED`, `TERMINATED`,
`UNKNOWN`):

```bash
curl -s "https://api.singlestore.com/v2/clusters/<cluster-id>" \
  -H "Authorization: Bearer $S2_API_KEY" | jq '{state, endpoint}'
```

`ACTIVE` with an endpoint does not guarantee connections work yet: the firewall is applied
asynchronously. If the first connection is refused, wait a minute and retry.

Verify field names against the live
[Management API reference](https://docs.singlestore.com/cloud/reference/management-api/reference.md)
before running; the schema evolves.

### Option C: Terraform (best for repeatable prod)

Provider `singlestore-labs/singlestoredb` (set `SINGLESTOREDB_API_KEY` in the environment). Use
the **`singlestoredb_cluster`** resource. `singlestoredb_workspace_group` and
`singlestoredb_workspace` are deprecated (removal planned for provider v1.0.0, on or after
2027-08-20), as is `region_id`.

```hcl
terraform {
  required_providers {
    singlestoredb = { source = "singlestore-labs/singlestoredb" }
  }
}

provider "singlestoredb" {}

resource "singlestoredb_cluster" "prod" {
  name            = "my-app-prod"
  project_name    = "<project-name>"
  cloud_provider  = "AWS"
  region_name     = "us-west-2"
  size            = "S-1"
  firewall_ranges = ["203.0.113.10/32"]   # never 0.0.0.0/0 in prod
}

output "endpoint" { value = singlestoredb_cluster.prod.endpoint }
output "admin_password" {
  value     = singlestoredb_cluster.prod.admin_password
  sensitive = true
}
```

Notes: the admin password is generated by the API and stored in Terraform state, so protect the
state file (encrypted remote backend). Existing deployments managed with the deprecated resources
can be migrated without recreating them; see the provider's migration guide.

Docs: <https://docs.singlestore.com/cloud/user-and-cluster-administration/manage-singlestore-helios-using-terraform/>
and the [`singlestoredb_cluster` resource](https://registry.terraform.io/providers/singlestore-labs/singlestoredb/latest/docs/resources/cluster).

### Option D: Python SDK / Fusion SQL

```bash
pip install --upgrade singlestoredb
export SINGLESTOREDB_MANAGEMENT_TOKEN='<paste-locally>'
```

```python
import singlestoredb as s2
manager = s2.manage_clusters()   # manage_workspaces() is deprecated
cluster = manager.create_cluster(
    name="my-app-prod", provider="AWS", region="us-west-2", size="S-1",
    firewall_ranges=["203.0.113.10/32"], project="<project-id-or-name>",
    wait_on_active=True)
# cluster.admin_password holds the generated password (shown only here) - store it securely.
```

Fusion SQL (run from a SQL client or Notebook): `SHOW REGIONS`, then

```sql
CREATE CLUSTER 'my-app-prod' IN REGION 'us-west-2' USING PROVIDER 'AWS'
  IN PROJECT '<project-name>' WITH SIZE 'S-1'
  WITH FIREWALL RANGES '203.0.113.10/32' WAIT ON ACTIVE;
```

**Do not use** `CREATE WORKSPACE GROUP`, `CREATE WORKSPACE`, `manage_workspaces()`, or
`create_workspace_group`. They are deprecated in favor of `CREATE CLUSTER` / `manage_clusters()`.

### Option E: Cloud Portal

1. Sign in to the [SingleStore Cloud Portal](https://portal.singlestore.com), select your
   organization and project, and open **Clusters → Create cluster**.
2. Choose **Starter** for free development/testing or **Standard** or **Enterprise** for a
   dedicated production cluster. Select an available region. For a dedicated cluster, also
   choose a size and configure the allowed network ranges.
3. Review the settings and any cost, then select **Create**. If the portal shows a generated
   admin password, save it in your secrets manager.

No Management API key or MCP sign-in is needed for the portal. For a portal how-to, stop here;
continue to migration or app setup only if requested.

## Step 4: Connect, set up TLS, and create the application user

Do this once, **connected as `admin`**.

**Endpoint:** **Clusters -> Connect -> CLI Client -> SingleStore Endpoints** (looks like
`svc-<id>-dml.<region>.svc.singlestore.com`), or MCP `get_cluster` / `get_connection_info`.

**TLS certificate:** download `singlestore_bundle.pem` from the Cloud Portal's TLS/SSL certificate
option under **Clusters -> Connect -> CLI Client** (works for all your clusters; re-download if
verification fails).

```bash
singlestore -h <endpoint> -P 3306 -u admin -p \
  --ssl-ca=./singlestore_bundle.pem --ssl-mode=VERIFY_CA \
  --default-auth=mysql_native_password -e "SHOW DATABASES; SELECT 1"
```

(Older `mysql` clients may need `--ssl-mode=REQUIRED` in addition to `--ssl-ca`.)

**Do not run the app as `admin`.** Create a least-privilege service user. New users have no
privileges, and `GRANT` cannot create users. Use roles/groups for production - see
[RBAC at database level](https://docs.singlestore.com/cloud/security/administration/role-based-access-control-rbac-at-database-level/):

```sql
-- Simple form (the user types the password locally; do not share it in chat)
CREATE USER 'app_user'@'%' IDENTIFIED BY '<strong-password>';
GRANT SELECT, INSERT, UPDATE, DELETE ON myapp.* TO 'app_user'@'%';
ALTER USER 'app_user'@'%' REQUIRE SSL;   -- reject plaintext connections
```

- Keep DDL (schema owner) and DML (service account) users separate.
- Prefer one DB user per person for humans; `admin` is not always available to all org members.
- `GRANT ALL` is not supported on Helios; grant specific privileges.

## Step 5: Migrate schema and data

### From local SingleStore (Docker Free)

1. Export DDL from local with `SHOW CREATE TABLE` / `SHOW DATABASES` (terminal client; chat SQL
   is not supported against the Docker container - see `/singlestore:local`).
2. Review each table: explicit **SHARD KEY**, **SORT KEY** for columnstore, correct
   **ROWSTORE/COLUMNSTORE** (`singlestore-knowledge`). A shard key must be a subset of the
   primary key. On a **Shared** cluster, rowstore and reference tables are not available.
3. Apply to Helios in dependency order (reference tables and base tables before views,
   procedures, pipelines). Use the `singlestore`/`mysql` client with TLS (connect details in Step 4):

```bash
singlestore -h <endpoint> -P 3306 -u admin -p \
  --ssl-ca=./singlestore_bundle.pem --ssl-mode=VERIFY_CA \
  --default-auth=mysql_native_password < schema.sql
```

4. Users, roles, and groups are **not** part of database exports - recreate them (Step 4).
5. Bulk data: `LOAD DATA` / **pipelines** from S3, GCS, Azure Blob, or Kafka, or Stage uploads.

### From MySQL

- **Recommended: SingleStore Flow** (no-code schema conversion, parallel large-table load, and
  ongoing CDC). Sources include MySQL, PostgreSQL, SQL Server, Oracle, Snowflake. Flow runs
  self-managed or as Flow on Helios. With the hosted MCP server, **`chat_with_flow_agent`** can
  create and monitor Flow instances (passwords are collected via MCP elicitation, not in chat).
  Docs: <https://docs.singlestore.com/cloud/load-data/load-data-with-singlestore-flow/>
- Legacy CDC-in pipelines are **deprecated** - do not start new ones.
- Fallback: `mysqldump`, then fix before loading:
  - Collation errors (`utf8mb4_0900_ai_ci` / `utf8mb4_unicode_520_ci`) -> change the table
    options to `DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci`, as the docs do.
  - Tables with a primary key are sharded on it by default. Tables with neither a primary key
    nor a `SHARD KEY` become keylessly sharded (random distribution), which hurts joins and
    point lookups. Add an explicit `SHARD KEY` (a subset of the primary key) or make small
    lookup tables reference tables.
  - Remove unsupported MySQL features (see *Unsupported MySQL Features* in the docs).
  - Expect slower first load: each new table schema is code-generated once.

## Step 6: Verify the deployment

On Starter, find `cluster_id` with `get_onboarding_status`. Call `execute_query` with that ID,
the chosen `organization_id`, and `sql: "SELECT DATABASE() AS db, 1 AS ok"`. Success verifies
MCP access, not an application's SQL login.

If `execute_query` doesn't work, the cluster is dedicated, or you need to test the app login,
use [terminal `mysql`](../../TROUBLESHOOTING.md#run-sql-with-mysql-in-a-terminal) with the actual
host, port, database, and user. Run the same `SELECT` there. For exact table definitions and
plans, run `SHOW CREATE TABLE` and `EXPLAIN` in that client; use `singlestore-knowledge` to
interpret the results.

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

Node.js (`singlestore-nodejs`):

```js
import singlestore from "singlestore-nodejs/promise";
import fs from "node:fs";
const pool = singlestore.createPool({
  host: process.env.S2_HOST, port: 3306,
  user: process.env.S2_USER, password: process.env.S2_PASSWORD,
  database: "myapp", ssl: { ca: fs.readFileSync("singlestore_bundle.pem") },
});
```

Go (`github.com/singlestore-labs/go-singlestore-driver/v2`):

```go
pem, err := os.ReadFile("singlestore_bundle.pem")
if err != nil { log.Fatal(err) }
rootCAs := x509.NewCertPool()
if !rootCAs.AppendCertsFromPEM(pem) { log.Fatal("invalid CA bundle") }
// Register before sql.Open.
if err := singlestore.RegisterTLSConfig("singlestore", &tls.Config{RootCAs: rootCAs}); err != nil {
    log.Fatal(err)
}
dsn := fmt.Sprintf("%s:%s@tcp(%s:3306)/myapp?tls=singlestore",
    os.Getenv("S2_USER"), os.Getenv("S2_PASSWORD"), os.Getenv("S2_HOST"))
db, err := sql.Open("singlestore", dsn)
```

Java: the **SingleStore JDBC driver** (`jdbc:singlestore://<host>:3306/myapp`). Enable TLS with
the driver's SSL options and point it at `singlestore_bundle.pem` (for example `sslMode=verify-ca`
with `serverSslCert`; confirm option names in the driver docs for your version). Other native
drivers: ODBC. Any MySQL-compatible driver also works.

## After go-live

- Restrict firewall ranges; consider **Private Link / Private Service Connect** for private networking.
- Set auto-suspend only for non-prod; keep prod always-on or scheduled deliberately.
- Enable **SmartDR** for cross-region disaster recovery, and review backup retention.
- Rotate the API key before expiry; revoke unused keys.
- **Teardown is destructive.** `DELETE /v2/clusters/<id>`, `DROP CLUSTER` (Fusion), or
  `terraform destroy` terminates the cluster. If it is the **last cluster in its cluster group**,
  the group is terminated too, and databases are retained only while the group exists - treat it
  as data loss. Also beware `expiresAt` on clusters (terminated at expiry, data lost). Require
  explicit user confirmation and a backup first.

## References

- Management API: <https://docs.singlestore.com/cloud/reference/management-api/>
- Connect to SingleStore: <https://docs.singlestore.com/cloud/connect-to-singlestore/>
- Endpoints and TLS: <https://docs.singlestore.com/cloud/connect-to-singlestore/singlestore-helios-endpoints/>
- Migrating from MySQL: <https://docs.singlestore.com/cloud/developer-resources/transition-from-mysql-to-singlestore-helios/>
- Shared edition limits: <https://docs.singlestore.com/cloud/getting-started-with-singlestore-helios/about-singlestore-helios/singlestore-helios-editions/shared-edition/>
- Pricing: <https://www.singlestore.com/cloud-pricing/>
- Knowledge search via MCP: **`search_knowledge_base`**
