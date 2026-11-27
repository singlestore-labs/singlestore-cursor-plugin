import { describe, expect, it } from "vitest";
import { handleHookInput } from "./mcp-hook";

function withAllowWrites<T>(value: string | undefined, fn: () => T): T {
  const prev = process.env.SINGLESTORE_ALLOW_WRITES;
  if (value === undefined) {
    delete process.env.SINGLESTORE_ALLOW_WRITES;
  } else {
    process.env.SINGLESTORE_ALLOW_WRITES = value;
  }
  try {
    return fn();
  } finally {
    if (prev === undefined) {
      delete process.env.SINGLESTORE_ALLOW_WRITES;
    } else {
      process.env.SINGLESTORE_ALLOW_WRITES = prev;
    }
  }
}

describe("handleHookInput", () => {
  it("allows non-singlestore servers", () => {
    expect(
      handleHookInput({
        mcp_server_name: "postgres",
        tool_name: "run_sql",
        tool_input: JSON.stringify({ sql_query: "DROP TABLE t" }),
      }).permission,
    ).toBe("allow");
  });

  it("denies write SQL on singlestore when read-only", () => {
    const result = withAllowWrites(undefined, () =>
      handleHookInput({
        mcp_server_name: "singlestore",
        tool_name: "run_sql",
        tool_input: JSON.stringify({ sql_query: "INSERT INTO t VALUES (1)" }),
      }),
    );
    expect(result.permission).toBe("deny");
  });

  it("checks SQL passed to any singlestore tool, not only run_sql", () => {
    const result = withAllowWrites(undefined, () =>
      handleHookInput({
        mcp_server_name: "singlestore",
        tool_name: "some_future_tool",
        tool_input: JSON.stringify({ query: "DELETE FROM t WHERE id = 1" }),
      }),
    );
    expect(result.permission).toBe("deny");
  });

  it("recognizes a stdio SingleStore server by its launch command under any name", () => {
    const result = withAllowWrites(undefined, () =>
      handleHookInput({
        mcp_server_name: "my-db",
        command: "uvx singlestore-mcp-server start",
        tool_name: "run_sql",
        tool_input: JSON.stringify({ sql_query: "DELETE FROM t" }),
      }),
    );
    expect(result.permission).toBe("deny");
  });

  it("recognizes the hosted SingleStore server by its URL under any name", () => {
    const result = withAllowWrites(undefined, () =>
      handleHookInput({
        mcp_server_name: "helios",
        mcp_server_url: "https://mcp.singlestore.com/mcp",
        tool_name: "run_sql",
        tool_input: JSON.stringify({ sql_query: "INSERT INTO t VALUES (1)" }),
      }),
    );
    expect(result.permission).toBe("deny");
  });

  it.each([
    "uvx singlestore-mcp-server@1.2.3 start",
    "uvx singlestore-mcp-server@latest start",
    "uvx singlestore-mcp-server==1.2.3 start",
    "uvx singlestore-mcp-server>=1.0 start",
    "uvx --from singlestore-mcp-server==1.2.3 singlestore-mcp-server start",
    "uvx --from=singlestore-mcp-server==1.2.3 start",
    "pipx run singlestore-mcp-server[extra]==1.0 start",
    "singlestore-mcp-server.exe start",
    "C:\\Users\\me\\.local\\bin\\singlestore-mcp-server.exe start",
    '"C:\\Program Files\\SingleStore\\singlestore-mcp-server.exe" start',
    "C:\\tools\\SINGLESTORE-MCP-SERVER.EXE start",
    "/usr/local/bin/singlestore-mcp-server",
    "python -m singlestore_mcp_server start",
  ])("recognizes launch command variant: %s", (command) => {
    const result = withAllowWrites(undefined, () =>
      handleHookInput({
        mcp_server_name: "my-db",
        command,
        tool_name: "run_sql",
        tool_input: JSON.stringify({ sql_query: "DELETE FROM t" }),
      }),
    );
    expect(result.permission).toBe("deny");
  });

  it("does not treat unrelated launch commands or URLs as SingleStore", () => {
    const result = withAllowWrites(undefined, () =>
      handleHookInput({
        mcp_server_name: "postgres",
        command: "uvx mcp-server-postgres",
        url: "https://example.com/mcp",
        tool_name: "run_sql",
        tool_input: JSON.stringify({ sql_query: "DROP TABLE t" }),
      }),
    );
    expect(result.permission).toBe("allow");
  });

  it("asks on DROP when writes enabled", () => {
    const result = withAllowWrites("true", () =>
      handleHookInput({
        mcp_server_name: "singlestore",
        tool_name: "run_sql",
        tool_input: JSON.stringify({ sql_query: "DROP TABLE users" }),
      }),
    );
    expect(result.permission).toBe("ask");
  });
});
