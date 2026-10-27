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

/** Split SQL on semicolons outside of string / identifier quotes. */
export function splitSqlStatements(sql: string): string[] {
  const stripped = stripSqlComments(sql);
  if (!stripped) {
    return [];
  }

  const statements: string[] = [];
  let start = 0;
  let quote: "'" | '"' | "`" | null = null;

  for (let i = 0; i < stripped.length; i++) {
    const c = stripped[i];
    const next = stripped[i + 1];

    if (quote) {
      if (c === quote) {
        if (next === quote) {
          i++;
          continue;
        }
        quote = null;
      }
      continue;
    }

    if (c === "'" || c === '"' || c === "`") {
      quote = c;
      continue;
    }

    if (c === ";") {
      const part = stripped.slice(start, i).trim();
      if (part) {
        statements.push(part);
      }
      start = i + 1;
    }
  }

  const tail = stripped.slice(start).trim();
  if (tail) {
    statements.push(tail);
  }

  return statements;
}

function decisionRank(decision: GuardDecision): number {
  switch (decision) {
    case "deny":
      return 3;
    case "ask":
      return 2;
    case "allow":
      return 1;
  }
}

function strictestResult(a: GuardResult, b: GuardResult): GuardResult {
  const rankA = decisionRank(a.decision);
  const rankB = decisionRank(b.decision);
  if (rankB > rankA) {
    return b;
  }
  if (rankA > rankB) {
    return a;
  }
  return a.reason ? a : b;
}

function hasWhereClause(statement: string, verb: "DELETE" | "UPDATE"): boolean {
  const pattern = new RegExp(`\\b${verb}\\b[\\s\\S]*\\bWHERE\\b`, "i");
  return pattern.test(statement);
}

function classifySingleStatement(statement: string, allowWrites: boolean): GuardResult {
  if (!statement.trim()) {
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

export function classifySql(sql: string, allowWrites: boolean): GuardResult {
  if (!sql || !sql.trim()) {
    return { decision: "allow" };
  }

  const statements = splitSqlStatements(sql);
  if (statements.length === 0) {
    return { decision: "allow" };
  }

  let combined: GuardResult = { decision: "allow" };
  for (const statement of statements) {
    combined = strictestResult(combined, classifySingleStatement(statement, allowWrites));
  }
  return combined;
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
