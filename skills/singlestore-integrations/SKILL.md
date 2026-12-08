---
name: singlestore-integrations
description: >-
  Use when the user wants to connect an app, driver, ORM, framework, or tool to SingleStore, or asks how a specific connector works.
license: MIT
metadata:
  author: SingleStore
  version: "0.1.0"
---

# SingleStore integrations

## How to use the sources

Pick the sources whose names and descriptions match the question. Fetch them and answer from what they say. Cite the URL you used.

The sources are not ranked. Treat all of them as equal, and read more than one when the question spans several.

If the sources disagree, report both and cite both. Do not pick one silently.

If no listed source matches the question, say so. Try the SingleStore MCP `search_knowledge_base` tool, and search the web for the integration's official documentation only if that doesn't answer it.

If there is no SingleStore driver or connector, a standard MySQL client usually works. Prefer a SingleStore connector when one exists, and read the `singlestore-knowledge` skill for the compatibility gaps.

If you can't get a source - the fetch fails, no web tool is available, or the MCP tool is unavailable or blocked - say so, give the user the URL, and don't present an unverified answer as sourced. Do not guess.

Skip build and release instructions in READMEs unless the user asks about development.

## Sources

- **Java/JDBC driver: website.** `https://docs.singlestore.com/cloud/developer-resources/connect-with-application-development-tools/connect-with-java-jdbc/the-singlestore-jdbc-driver/`. Installing the JDBC driver, its connection string and parameters, connection pooling, failover, and fetch size.
- **Java/JDBC driver: README.** `https://raw.githubusercontent.com/memsql/S2-JDBC-Connector/master/README.md`. SOCKS proxy settings and reading and writing VECTOR and BSON values with extended types.
- **R2DBC connector: README.** `https://raw.githubusercontent.com/singlestore-labs/singlestore-connector-r2dbc/master/README.md`. R2DBC connections, connection options, and failover behavior.
- **ODBC driver: website.** `https://docs.singlestore.com/cloud/developer-resources/connect-with-application-development-tools/connect-with-odbc/the-singlestore-odbc-driver/`. Installing the ODBC driver on Windows, macOS, or Linux, DSN settings, and JWT or browser SSO sign-in.
- **.NET connector: website.** `https://docs.singlestore.com/cloud/developer-resources/connect-with-application-development-tools/connect-with-net-and-net-core/`. Setting up SingleStoreConnector in .NET / .NET Core and running basic CRUD operations.
- **.NET connector: connection options.** `https://raw.githubusercontent.com/memsql/SingleStoreNETConnector/master/docs/content/connection-options.md`. SingleStoreConnector connection string options, pooling, SSL/TLS, and timeouts.
- **Python SDK: README.** `https://raw.githubusercontent.com/singlestore-labs/singlestoredb-python/main/README.md`. Installing the Python SDK with its optional extras and its main features, such as authentication options and the vector store.
- **Python SDK: getting started.** `https://singlestoredb-python.labs.singlestore.com/getting-started.html`. Connecting with DB-API parameters or a URL, query parameter substitution, and fetching results.
- **Python SDK: API reference.** `https://singlestoredb-python.labs.singlestore.com/api.html`. Exact signatures of Python SDK functions and classes, such as `connect()` and the management API.
- **Node.js driver: README.** `https://raw.githubusercontent.com/singlestore-labs/singlestore-nodejs/master/README.md`. Installing the Node.js driver from npm, a basic query, and migrating from MySQL2.
- **Node.js driver: quickstart.** `https://singlestore-labs.github.io/singlestore-nodejs/docs`. Node.js query placeholders, prepared statements, promises, and connection pools.
- **Node.js driver: documentation.** `https://singlestore-labs.github.io/singlestore-nodejs/docs/documentation`. How the Node.js driver differs from node-mysql, such as DECIMAL, JSON, and zeroFill handling, and benchmarks.
- **Go driver: README.** `https://raw.githubusercontent.com/singlestore-labs/go-singlestore-driver/master/README.md`. The v2 Go database driver: DSN format, pool settings, query cancellation, and differences from go-sql-driver/mysql. This is the database driver, not the Management API SDK.
- **ADBC driver: website.** `https://adbc-drivers.org/drivers/singlestore/`. Connecting from Python with `adbc_driver_manager` and a `mysql://` URI, supported features, and type mappings.
- **LangChain integration: README.** `https://raw.githubusercontent.com/singlestore-labs/langchain-singlestore/main/libs/langchain-singlestore/README.md`. The LangChain vector store, chat message history, semantic cache, embeddings, and SQL database retriever.
- **LangGraph integration: README.** `https://raw.githubusercontent.com/singlestore-labs/langchain-singlestore/main/libs/langgraph-singlestore/README.md`. The LangGraph checkpoint saver and the long-term memory store.
- **Haystack integration: README.** `https://raw.githubusercontent.com/singlestore-labs/singlestore-haystack/main/README.md`. The Haystack document store: running SingleStore locally, writing and retrieving documents, and index configuration.
- **Semantic Kernel vector store connector: README.** `https://raw.githubusercontent.com/singlestore-labs/singlestore-semantic-kernel-dotnet-connector/main/README.md`. The .NET Semantic Kernel vector store connector: setup, data mapping, and limitations.
- **Microsoft Agent Framework connector: README.** `https://raw.githubusercontent.com/singlestore-labs/singlestore-maf-dotnet/main/README.md`. The .NET Microsoft Agent Framework connector: chat history, agent sessions, checkpoints, and agent files.
- **Kafka connector: README.** `https://raw.githubusercontent.com/memsql/singlestore-kafka-connector/master/README.md`. The Kafka sink connector: configuration, auto-created tables, exactly-once delivery, upserts, data types, and table keys.
- **SingleStore Apache Beam: website.** `https://docs.singlestore.com/cloud/load-data/integrate-with-singlestore-helios/load-data-from-apache-beam/`. An end-to-end Apache Beam read and write example with SingleStore.
- **Spark connector: README.** `https://raw.githubusercontent.com/memsql/singlestore-spark-connector/master/README.md`. The Spark connector's options, reads and writes, examples, and passing options to the JDBC driver.
- **dbt adapter: README.** `https://raw.githubusercontent.com/memsql/dbt-singlestore/master/README.md`. The dbt-singlestore adapter: installation, profile settings, supported features, reference tables, and supported versions.
- **Power BI connector: README.** `https://raw.githubusercontent.com/singlestore-labs/power-bi-connector/master/README.md`. The Power BI connector's JWT and SSO sign-in, the on-premises gateway, and its behavior notes.
- **Tableau connector: website.** `https://docs.singlestore.com/cloud/query-data/connect-with-analytics-and-bi-tools/connect-with-tableau/connect-with-tableau/`. Installing the Tableau connector and JDBC driver, connecting Tableau to SingleStore, and best practices for dashboards.
- **Metabase connector: README.** `https://raw.githubusercontent.com/singlestore-labs/metabase/master/README.md`. The Metabase driver's connection options and installing it in a self-hosted Metabase.
- **Dremio connector: README.** `https://raw.githubusercontent.com/memsql/dremio-singlestore/master/README.md`. The Dremio ARP connector: how pushdown is set in the ARP YAML file and how to install the connector and JDBC driver in Dremio.
- **SAS CAS client library: README.** `https://raw.githubusercontent.com/singlestore-labs/sas-libclient/master/README.md`. The `libs2client` parallel read workflow for SAS CAS.
- **VS Code extension: README.** `https://raw.githubusercontent.com/singlestore-labs/singlestore-vscode/main/README.md`. The SingleStore VS Code extension: connection profiles, running SQL, query history, and the object explorer.
- **IntelliJ plugin: README.** `https://raw.githubusercontent.com/singlestore-labs/singlestore-intellij-plugin/main/README.md`. The SingleStore IntelliJ plugin: requirements, connections, running SQL, and query history.
- **Vim plugin: README.** `https://raw.githubusercontent.com/singlestore-labs/singlestore-vim/main/README.md`. Installing and configuring the SingleStore Vim client and its commands.
- **Emacs client: README.** `https://raw.githubusercontent.com/singlestore-labs/singlestore-emacs/main/README.md`. Configuring the SingleStore Emacs client over TCP or WebSocket.
- **SingleStore SQL language server: README.** `https://raw.githubusercontent.com/singlestore-labs/language-server/main/README.md`. Installing and running the SingleStore SQL language server, its flags, TLS, and how clients connect to it.
- **Entity Framework Core provider: README.** `https://raw.githubusercontent.com/memsql/SingleStore.EntityFrameworkCore/master/README.md`. Installing the EF Core provider, `UseSingleStore`, scaffolding, and the time zone and migration lock options.
- **Entity Framework Core provider: website.** `https://docs.singlestore.com/cloud/developer-resources/connect-with-application-development-tools/connect-with-net-and-net-core/connect-using-entity-framework-core/`. EF Core features that SingleStore doesn't support, such as foreign keys and savepoints, and a CRUD example.
- **Django backend: README.** `https://raw.githubusercontent.com/singlestore-labs/django-singlestore/main/README.md`. Configuring the Django backend, its table storage types, and its limitations.
- **Django backend: blog guide.** `https://www.singlestore.com/blog/django-singlestore-integration-guide/`. Step-by-step Django Polls app tutorial with SingleStore: project setup, models, migrations, and many-to-many tables.
- **Laravel driver: README.** `https://raw.githubusercontent.com/singlestore-labs/singlestoredb-laravel-driver/main/README.md`. Configuring the Laravel driver, persistent connections, and schema builder options such as sort keys and reference tables.
- **Management API Go SDK: README.** `https://raw.githubusercontent.com/singlestore-labs/singlestore-go/main/README.md`. Installing the Go SDK for the SingleStore Management API. This is not the database driver.
- **Hasura data connector: README.** `https://raw.githubusercontent.com/singlestore-labs/singlestore-hasura-connector/main/README.md`. The Hasura connector: its supported features, setup, and environment variables.
- **Terraform provider: README.** `https://raw.githubusercontent.com/singlestore-labs/terraform-provider-singlestoredb/master/README.md`. The Terraform provider: managing clusters, the API key, the admin password, and migrating from workspace resources.
- **SQLAlchemy dialect: README.** `https://raw.githubusercontent.com/singlestore-labs/sqlalchemy-singlestoredb/main/README.md`. The SQLAlchemy dialect: connection URLs, table options such as shard and sort keys, vector search, and table types.
