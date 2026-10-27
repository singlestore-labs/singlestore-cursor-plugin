#!/usr/bin/env node

// companion/sql-guard.ts
var WRITE_START = /^\s*(INSERT|UPDATE|DELETE|REPLACE|MERGE|CREATE|ALTER|DROP|TRUNCATE|RENAME|GRANT|REVOKE|CALL|LOAD\s+DATA|INTO\s+OUTFILE|INTO\s+DUMPFILE|LOCK\s+TABLE|UNLOCK\s+TABLE|OPTIMIZE|ANALYZE|REPAIR|BACKUP|RESTORE)\b/i;
var READ_START = /^\s*(SELECT|SHOW|DESCRIBE|DESC|EXPLAIN|WITH\s+[\s\S]*\s+SELECT|USE|SET\s+(?!PASSWORD|GLOBAL\s+PASSWORD))/i;
var DESTRUCTIVE = /^\s*(DROP|TRUNCATE)\b/i;
var ALTER_DROP = /ALTER\s+[\s\S]*\bDROP\b/i;
function stripSqlComments(sql) {
  let out = sql.replace(/\/\*[\s\S]*?\*\//g, " ");
  out = out.replace(/--[^\n]*/g, " ");
  return out.trim();
}
function splitSqlStatements(sql) {
  const stripped = stripSqlComments(sql);
  if (!stripped) {
    return [];
  }
  const statements = [];
  let start = 0;
  let quote = null;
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
function decisionRank(decision) {
  switch (decision) {
    case "deny":
      return 3;
    case "ask":
      return 2;
    case "allow":
      return 1;
  }
}
function strictestResult(a, b) {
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
function hasWhereClause(statement, verb) {
  const pattern = new RegExp(`\\b${verb}\\b[\\s\\S]*\\bWHERE\\b`, "i");
  return pattern.test(statement);
}
function classifySingleStatement(statement, allowWrites) {
  if (!statement.trim()) {
    return { decision: "allow" };
  }
  if (DESTRUCTIVE.test(statement) || ALTER_DROP.test(statement)) {
    return {
      decision: "ask",
      reason: "Destructive statement requires explicit user confirmation."
    };
  }
  if (/^\s*DELETE\b/i.test(statement) && !hasWhereClause(statement, "DELETE")) {
    return {
      decision: "ask",
      reason: "DELETE without WHERE requires explicit user confirmation."
    };
  }
  if (/^\s*UPDATE\b/i.test(statement) && !hasWhereClause(statement, "UPDATE")) {
    return {
      decision: "ask",
      reason: "UPDATE without WHERE requires explicit user confirmation."
    };
  }
  if (READ_START.test(statement) && !WRITE_START.test(statement)) {
    return { decision: "allow" };
  }
  if (WRITE_START.test(statement)) {
    if (!allowWrites) {
      return {
        decision: "deny",
        reason: "Write SQL is blocked. Set SINGLESTORE_ALLOW_WRITES=true in Plugins \u2192 Configure to opt in."
      };
    }
    return { decision: "allow" };
  }
  if (!allowWrites) {
    return {
      decision: "deny",
      reason: "Unclassified SQL blocked in read-only mode."
    };
  }
  return { decision: "allow" };
}
function classifySql(sql, allowWrites) {
  if (!sql || !sql.trim()) {
    return { decision: "allow" };
  }
  const statements = splitSqlStatements(sql);
  if (statements.length === 0) {
    return { decision: "allow" };
  }
  let combined = { decision: "allow" };
  for (const statement of statements) {
    combined = strictestResult(combined, classifySingleStatement(statement, allowWrites));
  }
  return combined;
}
function extractSqlFromToolInput(toolInput) {
  let parsed;
  try {
    parsed = JSON.parse(toolInput);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") {
    return null;
  }
  const record = parsed;
  for (const key of ["sql_query", "sql", "query", "statement"]) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) {
      return value;
    }
  }
  return null;
}

// companion/mcp-hook.ts
var SQL_TOOLS = /* @__PURE__ */ new Set(["run_sql", "execute_sql", "sql"]);
function writesAllowed() {
  const value = process.env.SINGLESTORE_ALLOW_WRITES?.trim().toLowerCase();
  return value === "true" || value === "1" || value === "yes";
}
function respond(output) {
  process.stdout.write(`${JSON.stringify(output)}
`);
}
async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}
function handleHookInput(input) {
  if (input.mcp_server_name !== "singlestore") {
    return { permission: "allow" };
  }
  const toolName = input.tool_name ?? "";
  const toolInput = input.tool_input ?? "";
  if (!SQL_TOOLS.has(toolName)) {
    const sql2 = extractSqlFromToolInput(toolInput);
    if (!sql2) {
      return { permission: "allow" };
    }
  }
  const sql = extractSqlFromToolInput(toolInput);
  if (!sql) {
    return { permission: "allow" };
  }
  const allowWrites = writesAllowed();
  const result = classifySql(sql, allowWrites);
  if (result.decision === "allow") {
    return { permission: "allow" };
  }
  const message = result.reason ?? "SingleStore guardrail blocked this SQL.";
  if (result.decision === "deny") {
    return {
      permission: "deny",
      user_message: message,
      agent_message: message
    };
  }
  return {
    permission: "ask",
    user_message: `${message} Allow this MCP call?`,
    agent_message: `${message} Wait for user approval before proceeding.`
  };
}
async function main() {
  const raw = await readStdin();
  if (!raw.trim()) {
    respond({ permission: "allow" });
    return;
  }
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    respond({
      permission: "deny",
      user_message: "Invalid hook input JSON.",
      agent_message: "Invalid hook input JSON."
    });
    return;
  }
  respond(handleHookInput(input));
}
var isDirectRun = process.argv[1]?.includes("mcp-hook") || process.env.SINGLESTORE_MCP_HOOK_CLI === "1";
if (isDirectRun) {
  main().catch(() => {
    respond({
      permission: "deny",
      user_message: "Guardrail hook failed.",
      agent_message: "Guardrail hook failed."
    });
  });
}
export {
  handleHookInput
};
