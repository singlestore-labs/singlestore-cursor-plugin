#!/usr/bin/env node

import { classifySql, extractSqlFromToolInput } from "./sql-guard";

type HookInput = {
  tool_name?: string;
  tool_input?: string;
  mcp_server_name?: string;
  /** Stdio servers: the launch command and arguments. */
  command?: string;
  /** HTTP/SSE servers: the server URL. */
  url?: string;
  mcp_server_url?: string;
};

/**
 * A stdio launch command is treated as SingleStore if it contains `singlestore-mcp-server`
 * anywhere (case-insensitive), so version pins (`@1.2.3`, `==1.2.3`), Windows paths and `.exe`
 * suffixes are all covered. `singlestore_mcp_server` covers `python -m` module invocations.
 */
const SINGLESTORE_LAUNCH_MARKERS = ["singlestore-mcp-server", "singlestore_mcp_server"];

function isSingleStoreLaunchCommand(command: string): boolean {
  const normalized = command.toLowerCase();
  return SINGLESTORE_LAUNCH_MARKERS.some((marker) => normalized.includes(marker));
}
const SINGLESTORE_HOSTS = new Set(["mcp.singlestore.com"]);

/**
 * Recognize the SingleStore MCP server by its configured name, its stdio launch
 * command, or its hosted URL, so the guard still applies if the user named it differently.
 */
export function isSingleStoreServer(input: HookInput): boolean {
  if (input.mcp_server_name === "singlestore") {
    return true;
  }
  if (input.command && isSingleStoreLaunchCommand(input.command)) {
    return true;
  }
  for (const candidate of [input.mcp_server_url, input.url]) {
    if (!candidate) {
      continue;
    }
    try {
      if (SINGLESTORE_HOSTS.has(new URL(candidate).hostname)) {
        return true;
      }
    } catch {
      // Not a valid URL; ignore.
    }
  }
  return false;
}

type HookOutput = {
  permission: "allow" | "deny" | "ask";
  user_message?: string;
  agent_message?: string;
};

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
  if (!isSingleStoreServer(input)) {
    return { permission: "allow" };
  }

  const sql = extractSqlFromToolInput(input.tool_input ?? "");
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
