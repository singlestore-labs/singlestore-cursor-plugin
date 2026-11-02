#!/usr/bin/env node

import { classifySql, extractSqlFromToolInput } from "./sql-guard";

type HookInput = {
  tool_name?: string;
  tool_input?: string;
  mcp_server_name?: string;
};

type HookOutput = {
  permission: "allow" | "deny" | "ask";
  user_message?: string;
  agent_message?: string;
};

const SQL_TOOLS = new Set(["run_sql", "execute_sql", "sql"]);

function writesAllowed(): boolean {
  const value = process.env.SINGLESTORE_ALLOW_WRITES?.trim().toLowerCase();
  return value === "true" || value === "1" || value === "yes";
}

function respond(output: HookOutput): void {
  process.stdout.write(`${JSON.stringify(output)}\n`);
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export function handleHookInput(input: HookInput): HookOutput {
  if (input.mcp_server_name !== "singlestore") {
    return { permission: "allow" };
  }

  const toolName = input.tool_name ?? "";
  const toolInput = input.tool_input ?? "";

  if (!SQL_TOOLS.has(toolName)) {
    const sql = extractSqlFromToolInput(toolInput);
    if (!sql) {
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
      agent_message: message,
    };
  }

  return {
    permission: "ask",
    user_message: `${message} Allow this MCP call?`,
    agent_message: `${message} Wait for user approval before proceeding.`,
  };
}

async function main(): Promise<void> {
  const raw = await readStdin();
  if (!raw.trim()) {
    respond({ permission: "allow" });
    return;
  }

  let input: HookInput;
  try {
    input = JSON.parse(raw) as HookInput;
  } catch {
    respond({
      permission: "deny",
      user_message: "Invalid hook input JSON.",
      agent_message: "Invalid hook input JSON.",
    });
    return;
  }

  respond(handleHookInput(input));
}

const isDirectRun =
  process.argv[1]?.includes("mcp-hook") ||
  process.env.SINGLESTORE_MCP_HOOK_CLI === "1";

if (isDirectRun) {
  main().catch(() => {
    respond({
      permission: "deny",
      user_message: "Guardrail hook failed.",
      agent_message: "Guardrail hook failed.",
    });
  });
}
