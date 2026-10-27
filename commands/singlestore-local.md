---
name: singlestore-local
description: Start SingleStore Free in Docker for local development (/singlestore:local).
---

# /singlestore:local — SingleStore Free (Docker)

1. Verify **Docker** is installed and the daemon is running.
2. Run the plugin script from the repo (or installed plugin root):

   ```bash
   bash scripts/start-singlestore-free.sh
   ```

3. Read the script output for **host**, **port**, and credentials (never commit credentials to git).
4. **Helios hosted MCP** (`https://mcp.singlestore.com/mcp` + API key) remains the primary path for **cloud** clusters (management + agents; see **singlestore-setup**).
5. **SQL against the local container:**
   - Use MCP **stdio fallback**: `uvx singlestore-mcp-server start` with DB credentials from the script output (or MCP **R3** credential mode when documented).
   - Then run **singlestore-explore** / **singlestore-query** using **`run_sql`** on the stdio server.
6. After the container is healthy, run **singlestore-setup** to confirm which MCP profile is active before exploring schema.
7. For local DB concepts or performance questions, use **`singlestore-knowledge`** after schema context from explore/query.
