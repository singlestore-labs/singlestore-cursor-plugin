---
name: singlestore-local
description: Start SingleStore Free in Docker for local development (/singlestore:local).
---

# /singlestore:local — SingleStore Free (Docker)

1. Verify **Docker** is installed and the daemon is running on **this machine** (the script never runs in the cloud; each laptop needs its own Docker).
2. **If they already have local SingleStore Free**, do not assume a fresh install. Optionally check `docker ps --filter name=singlestore-free-dev` (or `SINGLESTORE_FREE_CONTAINER`). **`start-singlestore-free.sh` is safe to re-run:**
   - Container **already running** → script prints *Container already running*, refreshes **`~/.singlestore-free-dev.env`**, no new pull/run.
   - Container **stopped** → `docker start` on the existing container.
   - **No container** → pull image and create one (default name `singlestore-free-dev`, port `3306`).
   - Skip starting if they only want connection info—read existing **`~/.singlestore-free-dev.env`** or `docker inspect` when the container is already healthy.
   - **Port already in use** (e.g. another MySQL on 3306): suggest `SINGLESTORE_FREE_PORT=3307` (and matching env) or `--stop` / `--rm` on *this* plugin container if they want a clean replace—not another product’s DB.
3. **Resolve the plugin root** before running the script. The command file lives under the installed plugin, not the user’s open workspace—`bash scripts/...` fails if the shell cwd is some other project.
   - Prefer the enabled **SingleStore** plugin install directory (marketplace or **Settings → Plugins**).
   - **Local plugin dev:** `~/.cursor/plugins/local/singlestore/scripts/start-singlestore-free.sh`
   - **From plugin root:** `bash scripts/start-singlestore-free.sh`
   - Use **`--stop`** / **`--rm`** on the same path when tearing down.
4. Read the script output for **host**, **port**, and credentials. It also writes **`~/.singlestore-free-dev.env`** on this machine (do not commit; default gitignore in the plugin repo only applies when developing the plugin itself).
5. **Helios hosted MCP** (`https://mcp.singlestore.com/mcp`, OAuth sign-in) remains the primary path for **cloud** clusters (management + agents; see **singlestore-setup**).
6. **SQL against the local container:** chat-driven SQL is **not supported yet**. The MCP server's `run_sql` only accepts Helios workspace IDs and can't connect to a local host and port, so the stdio fallback (`uvx singlestore-mcp-server start`) can't query this container. Until the MCP server's database-credential mode is available, query the container from a terminal client (step 9).
7. After the container is healthy, run **singlestore-setup** to confirm which MCP profile is active before exploring schema (hosted Helios is separate from this Docker DB).
8. For local DB concepts or performance questions, use **`singlestore-knowledge`** after schema context from explore/query.
9. After the container is up (or was already running), offer an **interactive SQL client in the terminal**. Do not offer chat queries against this container (see step 6).
   - If the user explicitly asks the agent to run a query against this container, the agent may write the SQL with the **singlestore-knowledge** skill and run it with a terminal client. This path bypasses the MCP guardrails (the hook only checks MCP calls), and SingleStore is not responsible for it.
   - For the terminal, give copy-paste commands only (do not paste passwords into chat). Use **host**, **port**, and user from script output or **`~/.singlestore-free-dev.env`**; tell them to enter the password at the prompt or read it from the creds file locally.
   - Examples: `mysql -h 127.0.0.1 -P <port> -u root -p` or `docker exec -it singlestore-free-dev singlestore -u root -p` (container name from `SINGLESTORE_FREE_CONTAINER` if overridden).
