import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs, { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sql from "mssql";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { registerTools } from "./tools.js";
import { closeAll, getPool, withProjectContext } from "./connection-manager.js";

// mssql exposes these runtime fields, but @types/mssql omits them.
type PoolWithConfig = sql.ConnectionPool & { config: sql.config };
type RequestWithParent = sql.Request & { parent: PoolWithConfig };

// DB를 받는 tool과 각각의 최소 인자
const DATABASE_TOOLS: Record<string, Record<string, unknown>> = {
  get_all_tables: {},
  get_table_schema: { table_name: "T" },
  get_relationships: {},
  get_indexes: {},
  get_stored_procedures: {},
  get_sample_data: { table_name: "T" },
  run_select_query: { sql: "SELECT 1 AS x" },
  execute_sql: { sql: "SELECT 1 AS x" },
};

let project: string;
let client: Client;
let server: McpServer;
let events: string[];

function writeConfig(entry: Record<string, unknown>): void {
  writeFileSync(
    join(project, ".db-fetcher.json"),
    JSON.stringify({ connections: { open: "dev", dev: { server: "localhost", ...entry } } })
  );
}

async function call(name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: { project_dir: project, ...args } });
  const text = (result.content as { text: string }[])[0].text;
  return { isError: result.isError === true, text, data: result.isError ? null : JSON.parse(text) };
}

// 실제 handler, 풀 선택, 요청 생성은 그대로 쓰고 네트워크만 대체한다.
beforeEach(async (t) => {
  const { mock } = t as import("node:test").TestContext;
  events = [];
  project = mkdtempSync(join(tmpdir(), "db-multi-"));
  mock.method(sql.ConnectionPool.prototype, "connect", (async function (this: sql.ConnectionPool) {
    events.push(`connect-${(this as PoolWithConfig).config.database}`);
    Object.defineProperty(this, "connected", { value: true, configurable: true });
    return this;
  }) as typeof sql.ConnectionPool.prototype.connect);
  mock.method(sql.ConnectionPool.prototype, "close", (async function (this: sql.ConnectionPool) {
    events.push(`close-${(this as PoolWithConfig).config.database}`);
    Object.defineProperty(this, "connected", { value: false, configurable: true });
  }) as typeof sql.ConnectionPool.prototype.close);
  mock.method(sql.Request.prototype, "query", (async function (this: sql.Request, command: string) {
    const { database } = (this as RequestWithParent).parent.config;
    if (command.includes("fn_my_permissions")) {
      events.push(`permission-${database}`);
      return { recordset: [{ permission_name: database === "writable" ? "INSERT" : "SELECT" }] };
    }
    if (command.includes("HAS_PERMS_BY_NAME")) return { recordset: [] };
    events.push(`query-${database}`);
    const recordset = [{ table_name: "T", schema_name: "dbo", row_count: 1 }];
    return { recordset, recordsets: [recordset], rowsAffected: [1] };
  }) as unknown as typeof sql.Request.prototype.query);

  server = new McpServer({ name: "test", version: "1" });
  registerTools(server);
  client = new Client({ name: "test", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  await client.connect(b);
});

afterEach(async () => {
  await client.close();
  await server.close();
  await closeAll();
  rmSync(project, { recursive: true, force: true });
});

test("every tool except list_connections takes an optional database", async () => {
  const { tools } = await client.listTools();
  const withDatabase = tools.filter((tool) => "database" in (tool.inputSchema.properties ?? {}));
  assert.deepEqual(withDatabase.map((tool) => tool.name).sort(), Object.keys(DATABASE_TOOLS).sort());
  for (const tool of withDatabase) {
    assert.ok(!tool.inputSchema.required?.includes("database"), tool.name);
  }
});

test("every tool connects to the chosen database and reports it", async () => {
  writeConfig({ database: ["main", "Copy"], readonly: false });
  for (const [name, args] of Object.entries(DATABASE_TOOLS)) {
    events.length = 0;
    const result = await call(name, { ...args, database: "copy" });
    assert.ok(!result.isError, `${name}: ${result.text}`);
    assert.equal(result.data.env, "dev", name);
    assert.equal(result.data.database, "Copy", name);
    const queried = events.filter((event) => event.startsWith("query-"));
    assert.ok(queried.length > 0, name);
    assert.ok(queried.every((event) => event === "query-Copy"), `${name}: ${events}`);
  }
});

test("read tools use the first database when database is omitted", async () => {
  writeConfig({ database: ["main", "copy"], readonly: false });
  for (const [name, args] of Object.entries(DATABASE_TOOLS)) {
    if (name === "execute_sql") continue;
    const result = await call(name, args);
    assert.ok(!result.isError, `${name}: ${result.text}`);
    assert.equal(result.data.database, "main", name);
  }
  assert.ok(!events.some((event) => event.endsWith("-copy")), String(events));
});

test("alternating databases keeps one open pool per database", async () => {
  writeConfig({ database: ["main", "copy"], readonly: false });
  for (const database of ["main", "copy", "main", "copy"]) {
    assert.ok(!(await call("get_all_tables", { database })).isError);
  }
  assert.deepEqual(events, ["connect-main", "query-main", "connect-copy", "query-copy", "query-main", "query-copy"]);
});

test("an unlisted database is rejected without connecting", async () => {
  writeConfig({ database: ["main", "copy"], readonly: false });
  for (const [name, args] of Object.entries(DATABASE_TOOLS)) {
    const result = await call(name, { ...args, database: "master" });
    assert.ok(result.isError, name);
    assert.match(result.text, /Available: main, copy/, name);
  }
  assert.deepEqual(events, []);
});

test("execute_sql requires database when several are configured", async () => {
  writeConfig({ database: ["main", "copy"], readonly: false });
  const result = await call("execute_sql", { sql: "DELETE FROM dbo.T" });
  assert.ok(result.isError);
  assert.match(result.text, /database.*main, copy/s);
  assert.deepEqual(events, []);
});

test("execute_sql still allows omitting database when only one is configured", async () => {
  for (const database of ["main", ["main"]]) {
    writeConfig({ database, readonly: false });
    const result = await call("execute_sql", { sql: "DELETE FROM dbo.T" });
    assert.ok(!result.isError, result.text);
    assert.equal(result.data.database, "main");
  }
});

test("readonly environments check the account on every database", async () => {
  writeConfig({ database: ["main", "copy", "writable"] });
  assert.ok(!(await call("get_all_tables", { database: "main" })).isError);
  assert.ok(!(await call("get_all_tables", { database: "copy" })).isError);
  // 검사에 실패한 풀은 닫고 재사용하지 않는다. 다시 불러도 또 거부해야 한다.
  for (let i = 0; i < 2; i++) {
    const rejected = await call("get_all_tables", { database: "writable" });
    assert.ok(rejected.isError);
    assert.match(rejected.text, /"dev".*"writable".*INSERT/s);
  }
  assert.deepEqual(events, [
    "connect-main", "permission-main", "query-main",
    "connect-copy", "permission-copy", "query-copy",
    "connect-writable", "permission-writable", "close-writable",
    "connect-writable", "permission-writable", "close-writable",
  ]);
  const write = await call("execute_sql", { sql: "DELETE FROM dbo.T", database: "copy" });
  assert.ok(write.isError);
  assert.match(write.text, /readonly/);
});

test("the response names the queried database even if the config changes during the query", async (t) => {
  writeConfig({ database: ["main", "copy"], readonly: false });
  t.mock.method(sql.Request.prototype, "query", (async () => {
    writeConfig({ database: ["other-database"], readonly: false });
    return { recordset: [], recordsets: [], rowsAffected: [1] };
  }) as unknown as typeof sql.Request.prototype.query);
  const result = await call("execute_sql", { sql: "DELETE FROM dbo.T", database: "copy" });
  assert.ok(!result.isError, result.text);
  assert.equal(result.data.database, "copy");
});

test("USE statements are rejected without running a query", async () => {
  writeConfig({ database: "main", readonly: false });
  for (const [name, query] of [
    ["execute_sql", "USE copy; DELETE FROM dbo.T"],
    ["run_select_query", "SELECT 1 AS x USE copy"],
    ["run_select_query", "USE copy; SELECT 1 AS x"],
  ]) {
    const result = await call(name, { sql: query });
    assert.ok(result.isError, name);
    assert.match(result.text, /USE is not allowed/, name);
  }
  assert.deepEqual(events, []);
});

// 서버가 설정을 처음 읽은 직후, 접속하기 전에 외부에서 파일을 고친 상황을 만든다.
function editConfigAfterFirstRead(t: import("node:test").TestContext, entry: Record<string, unknown>): void {
  const original = fs.readFileSync;
  let edited = false;
  const mocked = t.mock.method(fs, "readFileSync", ((...args: Parameters<typeof fs.readFileSync>) => {
    const content = original(...args);
    if (!edited && String(args[0]) === join(project, ".db-fetcher.json")) {
      edited = true;
      writeConfig(entry);
    }
    return content;
  }) as typeof fs.readFileSync);
  syncBuiltinESMExports();
  t.after(() => {
    mocked.mock.restore();
    syncBuiltinESMExports();
  });
}

test("one call uses one config even if the file changes before connecting", async (t) => {
  writeConfig({ database: ["first", "copy"], readonly: false });
  editConfigAfterFirstRead(t, { database: ["second-edited", "copy"], readonly: false });
  const before = await call("get_all_tables");
  assert.ok(!before.isError, before.text);
  assert.equal(before.data.database, "first");
  assert.deepEqual(events, ["connect-first", "query-first"]);

  // 바뀐 설정은 다음 호출부터 쓴다.
  const after = await call("get_all_tables");
  assert.equal(after.data.database, "second-edited");
  assert.ok(events.includes("query-second-edited"));
});

test("execute_sql validates and connects with the same config", async (t) => {
  writeConfig({ database: "first", readonly: false });
  editConfigAfterFirstRead(t, { database: "second-edited", readonly: false });
  const result = await call("execute_sql", { sql: "DELETE FROM dbo.T" });
  assert.ok(!result.isError, result.text);
  assert.equal(result.data.database, "first");
  assert.deepEqual(events, ["connect-first", "query-first"]);
});

test("a failed permission check names the environment and database and keeps its cause", async (t) => {
  writeConfig({ database: ["main", "copy"] });
  const cause = new Error("Permission query timed out");
  t.mock.method(sql.Request.prototype, "query", (async () => {
    throw cause;
  }) as unknown as typeof sql.Request.prototype.query);
  t.mock.method(sql.ConnectionPool.prototype, "close", (async () => {
    throw new Error("close failed");
  }) as unknown as typeof sql.ConnectionPool.prototype.close);

  const result = await call("get_all_tables", { database: "copy" });
  assert.ok(result.isError);
  assert.match(result.text, /"dev".*"copy".*Permission query timed out/s);
  await assert.rejects(
    withProjectContext(project, () => getPool("dev", "copy")),
    (err: Error) => err.cause === cause
  );
});
