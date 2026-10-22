import { describe, expect, it } from "vitest";
import { handleHookInput } from "./mcp-hook";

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
    const prev = process.env.SINGLESTORE_ALLOW_WRITES;
    delete process.env.SINGLESTORE_ALLOW_WRITES;
    const result = handleHookInput({
      mcp_server_name: "singlestore",
      tool_name: "run_sql",
      tool_input: JSON.stringify({ sql_query: "INSERT INTO t VALUES (1)" }),
    });
    if (prev !== undefined) {
      process.env.SINGLESTORE_ALLOW_WRITES = prev;
    }
    expect(result.permission).toBe("deny");
  });

  it("asks on DROP when writes enabled", () => {
    const prev = process.env.SINGLESTORE_ALLOW_WRITES;
    process.env.SINGLESTORE_ALLOW_WRITES = "true";
    const result = handleHookInput({
      mcp_server_name: "singlestore",
      tool_name: "run_sql",
      tool_input: JSON.stringify({ sql_query: "DROP TABLE users" }),
    });
    if (prev === undefined) {
      delete process.env.SINGLESTORE_ALLOW_WRITES;
    } else {
      process.env.SINGLESTORE_ALLOW_WRITES = prev;
    }
    expect(result.permission).toBe("ask");
  });
});
