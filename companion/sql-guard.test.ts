import { describe, expect, it } from "vitest";
import { classifySql, extractSqlFromToolInput } from "./sql-guard";

describe("classifySql read-only mode", () => {
  it("allows SELECT", () => {
    expect(classifySql("SELECT 1", false).decision).toBe("allow");
  });

  it("allows SHOW", () => {
    expect(classifySql("SHOW DATABASES", false).decision).toBe("allow");
  });

  it("denies INSERT", () => {
    expect(classifySql("INSERT INTO t VALUES (1)", false).decision).toBe("deny");
  });

  it("denies UPDATE", () => {
    expect(classifySql("UPDATE t SET x = 1 WHERE id = 2", false).decision).toBe("deny");
  });

  it("denies CREATE TABLE", () => {
    expect(classifySql("CREATE TABLE t (id INT)", false).decision).toBe("deny");
  });

  it("asks on DROP even when writes allowed", () => {
    expect(classifySql("DROP TABLE t", true).decision).toBe("ask");
  });

  it("asks on DELETE without WHERE", () => {
    expect(classifySql("DELETE FROM t", true).decision).toBe("ask");
  });

  it("asks on UPDATE without WHERE", () => {
    expect(classifySql("UPDATE t SET x = 1", true).decision).toBe("ask");
  });

  it("allows UPDATE with WHERE when writes enabled", () => {
    expect(classifySql("UPDATE t SET x = 1 WHERE id = 2", true).decision).toBe("allow");
  });
});

describe("extractSqlFromToolInput", () => {
  it("reads sql_query field", () => {
    const sql = extractSqlFromToolInput(JSON.stringify({ sql_query: "SELECT 1" }));
    expect(sql).toBe("SELECT 1");
  });
});
