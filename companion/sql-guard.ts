export type GuardDecision = "allow" | "deny" | "ask";

export type GuardResult = {
  decision: GuardDecision;
  reason?: string;
};

type ScannedStatement = {
  /** Statement with comments removed and string literals intact. */
  text: string;
  /** Same as `text`, but with the contents of quoted strings and identifiers removed. */
  masked: string;
};

const WRITE_VERBS = new Set([
  "INSERT",
  "UPDATE",
  "DELETE",
  "REPLACE",
  "MERGE",
  "CREATE",
  "ALTER",
  "DROP",
  "TRUNCATE",
  "RENAME",
  "GRANT",
  "REVOKE",
  "CALL",
  "ECHO",
  "LOAD",
  "LOCK",
  "UNLOCK",
  "OPTIMIZE",
  "ANALYZE",
  "REPAIR",
  "BACKUP",
  "RESTORE",
  "START",
  "STOP",
  "KILL",
  "FLUSH",
  "ATTACH",
  "DETACH",
  "REBALANCE",
  "SNAPSHOT",
]);

const READ_VERBS = new Set(["SELECT", "SHOW", "DESCRIBE", "DESC", "EXPLAIN", "USE", "SET"]);

const CTE_MAIN_VERBS = new Set(["SELECT", "INSERT", "UPDATE", "DELETE", "REPLACE"]);

const EXPORT_TARGET = /\bINTO\s+(OUTFILE|DUMPFILE|S3|FS|KAFKA|AZURE|GCS|LINK)\b/i;

const NON_SESSION_SET = /\b(GLOBAL|PERSIST|PERSIST_ONLY|CLUSTER|PASSWORD)\b/i;

const WRITES_HINT = "Set SINGLESTORE_ALLOW_WRITES=true in Plugins → Configure to opt in.";

/**
 * Split SQL into statements, dropping comments and honoring quotes.
 * `backslashEscapes` mirrors the server's string-escape mode (off under NO_BACKSLASH_ESCAPES).
 * `/*! ... *\/` bodies are kept, because MySQL-compatible servers execute them.
 */
function scanStatements(sql: string, backslashEscapes: boolean): ScannedStatement[] {
  const statements: ScannedStatement[] = [];
  let text = "";
  let masked = "";
  let quote: "'" | '"' | "`" | null = null;
  let inExecutableComment = false;

  const flush = () => {
    if (text.trim()) {
      statements.push({ text: text.trim(), masked: masked.trim() });
    }
    text = "";
    masked = "";
  };

  for (let i = 0; i < sql.length; i++) {
    const c = sql[i];
    const next = sql[i + 1];

    if (quote) {
      text += c;
      if (backslashEscapes && c === "\\" && quote !== "`" && next !== undefined) {
        text += next;
        i++;
      } else if (c === quote) {
        if (next === quote) {
          text += next;
          i++;
        } else {
          masked += c;
          quote = null;
        }
      }
      continue;
    }

    if (c === "'" || c === '"' || c === "`") {
      quote = c;
      text += c;
      masked += c;
      continue;
    }

    const isDashComment = c === "-" && next === "-" && (i + 2 >= sql.length || sql.charCodeAt(i + 2) <= 32);
    if (c === "#" || isDashComment) {
      const newline = sql.indexOf("\n", i);
      i = newline === -1 ? sql.length : newline - 1;
      text += " ";
      masked += " ";
      continue;
    }

    if (c === "/" && next === "*") {
      if (sql[i + 2] === "!") {
        inExecutableComment = true;
        i += 2;
        while (/[0-9]/.test(sql[i + 1] ?? "")) {
          i++;
        }
      } else {
        const end = sql.indexOf("*/", i + 2);
        i = end === -1 ? sql.length : end + 1;
      }
      text += " ";
      masked += " ";
      continue;
    }

    if (inExecutableComment && c === "*" && next === "/") {
      inExecutableComment = false;
      i++;
      text += " ";
      masked += " ";
      continue;
    }

    if (c === ";") {
      flush();
      continue;
    }

    text += c;
    masked += c;
  }

  flush();
  return statements;
}

/** Split SQL on semicolons outside of string / identifier quotes, with comments removed. */
export function splitSqlStatements(sql: string): string[] {
  return scanStatements(sql, true).map((statement) => statement.text);
}

/** Blank out everything nested inside parentheses so only top-level clauses remain. */
function topLevelOnly(masked: string): string {
  let depth = 0;
  let out = "";
  for (const c of masked) {
    if (c === "(") {
      depth++;
      out += " ";
    } else if (c === ")") {
      depth = Math.max(0, depth - 1);
      out += " ";
    } else {
      out += depth === 0 ? c : " ";
    }
  }
  return out;
}

function words(text: string): string[] {
  return (text.match(/[A-Za-z_]+/g) ?? []).map((word) => word.toUpperCase());
}

function leadingVerb(masked: string): string | undefined {
  const first = /^[\s(]*([A-Za-z_]+)/.exec(masked)?.[1]?.toUpperCase();
  if (first !== "WITH") {
    return first;
  }
  return words(topLevelOnly(masked)).find((word) => CTE_MAIN_VERBS.has(word));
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

function destructiveReason(masked: string, verb: string | undefined): string | null {
  if (verb === "DROP" || verb === "TRUNCATE") {
    return "Destructive statement";
  }
  if (verb === "ALTER" && /\bDROP\b/i.test(masked)) {
    return "ALTER ... DROP";
  }
  if ((verb === "DELETE" || verb === "UPDATE") && !/\bWHERE\b/i.test(topLevelOnly(masked))) {
    return `${verb} without WHERE`;
  }
  return null;
}

function classifySingleStatement(masked: string, allowWrites: boolean): GuardResult {
  let verb = leadingVerb(masked);
  if (!verb) {
    return allowWrites ? { decision: "allow" } : { decision: "deny", reason: "Unclassified SQL blocked in read-only mode." };
  }

  if (verb === "PROFILE") {
    return classifySingleStatement(masked.replace(/^[\s(]*PROFILE\b/i, ""), allowWrites);
  }

  const destructive = destructiveReason(masked, verb);
  if (destructive) {
    if (!allowWrites) {
      return { decision: "deny", reason: `${destructive} is blocked in read-only mode. ${WRITES_HINT}` };
    }
    return { decision: "ask", reason: `${destructive} requires explicit user confirmation.` };
  }

  const isWrite =
    WRITE_VERBS.has(verb) ||
    EXPORT_TARGET.test(masked) ||
    (verb === "SET" && NON_SESSION_SET.test(masked));

  if (isWrite) {
    return allowWrites ? { decision: "allow" } : { decision: "deny", reason: `Write SQL is blocked. ${WRITES_HINT}` };
  }

  if (READ_VERBS.has(verb)) {
    return { decision: "allow" };
  }

  return allowWrites ? { decision: "allow" } : { decision: "deny", reason: "Unclassified SQL blocked in read-only mode." };
}

export function classifySql(sql: string, allowWrites: boolean): GuardResult {
  if (!sql || !sql.trim()) {
    return { decision: "allow" };
  }

  // The server's escape mode is unknown, so classify under both and keep the stricter result.
  let combined: GuardResult = { decision: "allow" };
  for (const backslashEscapes of [true, false]) {
    for (const statement of scanStatements(sql, backslashEscapes)) {
      combined = strictestResult(combined, classifySingleStatement(statement.masked, allowWrites));
    }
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
