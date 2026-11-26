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
