// #!/usr/bin/env node

// /**
//  * workspaceOpen hook: register this repository as a Cursor plugin for local dev
//  * (no marketplace install). See README "Local plugin load (Option A)".
//  */

// async function readStdin() {
//   const chunks = [];
//   for await (const chunk of process.stdin) {
//     chunks.push(chunk);
//   }
//   return Buffer.concat(chunks).toString("utf8");
// }

// const root = process.env.CURSOR_PROJECT_DIR;
// if (!root) {
//   process.stdout.write("{}\n");
//   process.exit(0);
// }

// await readStdin();
// process.stdout.write(`${JSON.stringify({ pluginPaths: [root] })}\n`);
