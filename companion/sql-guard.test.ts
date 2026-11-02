import { describe, expect, it } from "vitest";
import { classifySql, extractSqlFromToolInput, splitSqlStatements } from "./sql-guard";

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

describe("splitSqlStatements", () => {
  it("splits multiple statements", () => {
    expect(splitSqlStatements("SELECT 1; SELECT 2")).toEqual(["SELECT 1", "SELECT 2"]);
  });

  it("does not split on semicolons inside single-quoted strings", () => {
    expect(splitSqlStatements("SELECT 'a;b'")).toEqual(["SELECT 'a;b'"]);
  });

  it("handles escaped single quotes in strings", () => {
    expect(splitSqlStatements("SELECT 'it''s;still'")).toEqual(["SELECT 'it''s;still'"]);
  });

  it("does not split on semicolons inside double-quoted strings", () => {
    expect(splitSqlStatements('SELECT "x;y"')).toEqual(['SELECT "x;y"']);
  });

  it("does not split on semicolons inside backtick identifiers", () => {
    expect(splitSqlStatements("SELECT `col;name` FROM t")).toEqual(["SELECT `col;name` FROM t"]);
  });
});

describe("classifySql multi-statement", () => {
  it("denies read-only when any statement is a write", () => {
    expect(classifySql("SELECT 1; INSERT INTO t VALUES (1)", false).decision).toBe("deny");
  });

  it("asks when any statement is destructive", () => {
    expect(classifySql("SELECT 1; DROP TABLE t", false).decision).toBe("ask");
    expect(classifySql("SELECT 1; DROP TABLE t", true).decision).toBe("ask");
  });

  it("allows multiple read-only statements", () => {
    expect(classifySql("SELECT 1; SHOW DATABASES; SELECT 2", false).decision).toBe("allow");
  });

  it("denies trailing write after read in read-only mode", () => {
    expect(classifySql("SHOW TABLES; CREATE TABLE t (id INT)", false).decision).toBe("deny");
  });

  it("prefers deny over ask when batch mixes both", () => {
    expect(classifySql("DROP TABLE t; INSERT INTO t VALUES (1)", false).decision).toBe("deny");
  });

  it("still allows SELECT with semicolon inside a string literal", () => {
    expect(classifySql("SELECT 'a;b'", false).decision).toBe("allow");
  });
});

describe("extractSqlFromToolInput", () => {
  it("reads sql_query field", () => {
    const sql = extractSqlFromToolInput(JSON.stringify({ sql_query: "SELECT 1" }));
    expect(sql).toBe("SELECT 1");
  });
});
