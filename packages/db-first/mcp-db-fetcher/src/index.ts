#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { closeAll } from "./connection-manager.js";
import { registerTools } from "./tools.js";

// 도구 설명을 나중에 불러오는 클라이언트에서도 여러 DB를 쓸 수 있다는 것을 처음부터 알린다.
const instructions =
  "Reads MS SQL schemas and data, and runs SQL, using the project's .db-fetcher.json. " +
  "Call list_connections first and pass project_dir (the current project's absolute path) on every call. " +
  "One environment can list several databases on the same server: pass database on every call to choose one. " +
  "If omitted, the first one is used, except that execute_sql requires it when there are several. " +
  "To read several databases in one query, use run_select_query with three-part names (db.schema.table). " +
  "If it is unclear which database the user means, ask.";

const server = new McpServer({ name: "db-fetcher", version: "1.0.0" }, { instructions });

registerTools(server);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("✅ mcp:db-fetcher started (stdio transport)");
}

process.on("SIGINT", async () => {
  await closeAll();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  await closeAll();
  process.exit(0);
});

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
