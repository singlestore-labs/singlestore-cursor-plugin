export type GuardDecision = "allow" | "deny" | "ask";

export type GuardResult = {
  decision: GuardDecision;
  reason?: string;
};

const WRITE_START =
  /^\s*(INSERT|UPDATE|DELETE|REPLACE|MERGE|CREATE|ALTER|DROP|TRUNCATE|RENAME|GRANT|REVOKE|CALL|LOAD\s+DATA|INTO\s+OUTFILE|INTO\s+DUMPFILE|LOCK\s+TABLE|UNLOCK\s+TABLE|OPTIMIZE|ANALYZE|REPAIR|BACKUP|RESTORE)\b/i;

const READ_START =
  /^\s*(SELECT|SHOW|DESCRIBE|DESC|EXPLAIN|WITH\s+[\s\S]*\s+SELECT|USE|SET\s+(?!PASSWORD|GLOBAL\s+PASSWORD))/i;

const DESTRUCTIVE =
  /^\s*(DROP|TRUNCATE)\b/i;

const ALTER_DROP = /ALTER\s+[\s\S]*\bDROP\b/i;

function stripSqlComments(sql: string): string {
  let out = sql.replace(/\/\*[\s\S]*?\*\//g, " ");
  out = out.replace(/--[^\n]*/g, " ");
  return out.trim();
}

function firstStatement(sql: string): string {
  const stripped = stripSqlComments(sql);
  const semi = stripped.indexOf(";");
  return semi === -1 ? stripped : stripped.slice(0, semi).trim();
}

function hasWhereClause(statement: string, verb: "DELETE" | "UPDATE"): boolean {
  const pattern = new RegExp(`\\b${verb}\\b[\\s\\S]*\\bWHERE\\b`, "i");
  return pattern.test(statement);
}

export function classifySql(sql: string, allowWrites: boolean): GuardResult {
  if (!sql || !sql.trim()) {
    return { decision: "allow" };
  }

  const statement = firstStatement(sql);
  if (!statement) {
    return { decision: "allow" };
  }

  if (DESTRUCTIVE.test(statement) || ALTER_DROP.test(statement)) {
    return {
      decision: "ask",
      reason: "Destructive statement requires explicit user confirmation.",
    };
  }

  if (/^\s*DELETE\b/i.test(statement) && !hasWhereClause(statement, "DELETE")) {
    return {
      decision: "ask",
      reason: "DELETE without WHERE requires explicit user confirmation.",
    };
  }

  if (/^\s*UPDATE\b/i.test(statement) && !hasWhereClause(statement, "UPDATE")) {
    return {
      decision: "ask",
      reason: "UPDATE without WHERE requires explicit user confirmation.",
    };
  }

  if (READ_START.test(statement) && !WRITE_START.test(statement)) {
    return { decision: "allow" };
  }

  if (WRITE_START.test(statement)) {
    if (!allowWrites) {
      return {
        decision: "deny",
        reason:
          "Write SQL is blocked. Set SINGLESTORE_ALLOW_WRITES=true in Plugins → Configure to opt in.",
      };
    }
    return { decision: "allow" };
  }

  if (!allowWrites) {
    return {
      decision: "deny",
      reason: "Unclassified SQL blocked in read-only mode.",
    };
  }

  return { decision: "allow" };
}

export function extractSqlFromToolInput(toolInput: string): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(toolInput);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") {
    return null;
  }
  const record = parsed as Record<string, unknown>;
  for (const key of ["sql_query", "sql", "query", "statement"]) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) {
      return value;
    }
  }
  return null;
}
