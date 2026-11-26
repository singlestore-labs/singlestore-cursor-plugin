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

  it("denies destructive statements in read-only mode and asks when writes are allowed", () => {
    expect(classifySql("SELECT 1; DROP TABLE t", false).decision).toBe("deny");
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

describe("classifySql bypass attempts in read-only mode", () => {
  it.each([
    ["comment marker inside a string", "SELECT '--'; DROP TABLE t"],
    ["block comment markers inside strings", "SELECT '/*'; DELETE FROM t; SELECT '*/'"],
    ["executable comment", "SELECT 1 /*!; DROP TABLE t */"],
    ["versioned executable comment", "SELECT 1 /*!50000 ; DROP TABLE t */"],
    ["hash comment hiding a quote", "SELECT 1 # '\n; DROP TABLE t; SELECT '"],
    ["dash without whitespace is not a comment", "SELECT 1 --1; DROP TABLE t"],
    ["backslash-escaped quote", "SELECT 'a\\''; DROP TABLE t; SELECT '"],
    ["quote that only ends without backslash escapes", "SELECT 'a\\'; DROP TABLE t; SELECT '"],
    ["CTE followed by INSERT", "WITH x AS (SELECT 1) INSERT INTO t SELECT * FROM x"],
    ["CTE followed by DELETE", "WITH x AS ( SELECT 1 ) DELETE FROM t WHERE id IN (SELECT * FROM x)"],
    ["SELECT INTO OUTFILE", "SELECT * FROM t INTO OUTFILE '/tmp/x'"],
    ["SELECT INTO S3", "SELECT * FROM t INTO S3 'bucket/x' CONFIG '{}' CREDENTIALS '{}'"],
    ["SET GLOBAL", "SET GLOBAL max_connections = 1"],
    ["SET @@GLOBAL", "SET @@GLOBAL.max_connections = 1"],
    ["PROFILE wrapping a write", "PROFILE DELETE FROM t WHERE id = 1"],
  ])("denies %s", (_label, sql) => {
    expect(classifySql(sql, false).decision).toBe("deny");
  });

  it("allows session-level SET", () => {
    expect(classifySql("SET @global_count = 1", false).decision).toBe("allow");
    expect(classifySql("SET SESSION sql_select_limit = 10", false).decision).toBe("allow");
  });

  it("allows CTE followed by SELECT", () => {
    expect(classifySql("WITH x AS (SELECT 1) SELECT * FROM x", false).decision).toBe("allow");
  });

  it("allows PROFILE of a SELECT", () => {
    expect(classifySql("PROFILE SELECT * FROM t", false).decision).toBe("allow");
  });

  it("ignores write keywords inside string literals", () => {
    expect(classifySql("SELECT 'DROP TABLE t; DELETE FROM t'", false).decision).toBe("allow");
  });
});

describe("classifySql WHERE detection with writes enabled", () => {
  it("asks on UPDATE whose only WHERE is inside a string", () => {
    expect(classifySql("UPDATE t SET note = 'where'", true).decision).toBe("ask");
  });

  it("asks on UPDATE whose only WHERE is inside a subquery", () => {
    expect(classifySql("UPDATE t SET x = (SELECT y FROM u WHERE u.id = 1)", true).decision).toBe("ask");
  });

  it("asks on ALTER ... DROP but not when DROP is only in a string", () => {
    expect(classifySql("ALTER TABLE t DROP COLUMN c", true).decision).toBe("ask");
    expect(classifySql("ALTER TABLE t COMMENT = 'drop me'", true).decision).toBe("allow");
  });
});

describe("extractSqlFromToolInput", () => {
  it("reads sql_query field", () => {
    const sql = extractSqlFromToolInput(JSON.stringify({ sql_query: "SELECT 1" }));
    expect(sql).toBe("SELECT 1");
  });
});
