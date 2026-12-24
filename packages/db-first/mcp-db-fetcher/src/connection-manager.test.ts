import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, utimesSync, realpathSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { findConfigFile, loadConfig, getConfigLocation, resolveTarget, listConnections } from "./connection-manager.js";

let root: string;
let home: string;
let parent: string;
let local: string;

function writeConfig(dir: string, database: string): string {
  const path = join(dir, ".db-fetcher.json");
  writeFileSync(
    path,
    JSON.stringify({ connections: { open: "dev", dev: { server: "localhost", database } } })
  );
  return path;
}

function openDatabase(): string | string[] | undefined {
  const entry = loadConfig()?.connections.dev;
  return typeof entry === "object" ? entry.database : undefined;
}

// process.env를 통째로 바꾸면 일반 객체가 되어 os.homedir()에 반영되지 않는다. 키 단위로 복원한다.
const ENV_KEYS = ["CLAUDE_PROJECT_DIR", "USERPROFILE", "HOME"] as const;
const savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "db-fetcher-")));
  home = join(root, "home");
  parent = join(root, "work", "umbrella");
  local = join(parent, "database");
  mkdirSync(home, { recursive: true });
  mkdirSync(local, { recursive: true });

  process.env.CLAUDE_PROJECT_DIR = local;
  process.env.USERPROFILE = home; // os.homedir() on Windows
  process.env.HOME = home; // os.homedir() on POSIX
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  rmSync(root, { recursive: true, force: true });
});

test("local wins over parent and global", () => {
  writeConfig(home, "global-db");
  writeConfig(parent, "parent-db");
  const expected = writeConfig(local, "local-db");

  assert.deepEqual(findConfigFile(local, home), { path: expected, scope: "local" });
});

test("parent is used when there is no local config", () => {
  writeConfig(home, "global-db");
  const expected = writeConfig(parent, "parent-db");

  assert.deepEqual(findConfigFile(local, home), { path: expected, scope: "parent" });
});

test("global is used when neither local nor parent exists", () => {
  const expected = writeConfig(home, "global-db");

  assert.deepEqual(findConfigFile(local, home), { path: expected, scope: "global" });
});

test("home config reached by walking up is reported as global", () => {
  const underHome = join(home, "projects", "app");
  mkdirSync(underHome, { recursive: true });
  const expected = writeConfig(home, "global-db");

  assert.deepEqual(findConfigFile(underHome, home), { path: expected, scope: "global" });
});

test("explicit project mode never falls back to an existing home config", () => {
  writeConfig(home, "wrong-global-db");
  assert.equal(findConfigFile(local, home, false), null);
  const underHome = join(home, "project");
  mkdirSync(underHome);
  assert.equal(findConfigFile(underHome, home, false), null);
});

test("returns null when no config exists anywhere", () => {
  assert.equal(findConfigFile(local, home), null);
});

test("loadConfig switches to a local config created after the first load", () => {
  writeConfig(parent, "parent-db");
  assert.equal(openDatabase(), "parent-db");
  assert.equal(getConfigLocation()?.scope, "parent");

  writeConfig(local, "local-db");
  assert.equal(openDatabase(), "local-db");
  assert.equal(getConfigLocation()?.scope, "local");
});

test("loadConfig reloads when the same file is edited", () => {
  const path = writeConfig(local, "before");
  assert.equal(openDatabase(), "before");

  writeConfig(local, "after-edit");
  utimesSync(path, new Date(), new Date(Date.now() + 5000)); // mtime 해상도와 무관하게 변경을 보장
  assert.equal(openDatabase(), "after-edit");
});

test("loadConfig falls back when the loaded config is deleted", () => {
  writeConfig(home, "global-db");
  const path = writeConfig(local, "local-db");
  assert.equal(openDatabase(), "local-db");

  rmSync(path);
  assert.equal(openDatabase(), "global-db");
  assert.equal(getConfigLocation()?.scope, "global");
});

// ── 환경 하나에서 여러 DB 선택 ──────────────────────────────────────────────

function writeEntries(entries: Record<string, unknown>): void {
  writeFileSync(
    join(local, ".db-fetcher.json"),
    JSON.stringify({ connections: { open: "dev", ...entries } })
  );
}

test("resolveTarget accepts a single database string", () => {
  writeEntries({ dev: { server: "localhost", database: "vanuatu" } });

  const target = resolveTarget();
  assert.equal(target.env, "dev");
  assert.equal(target.database, "vanuatu");
  assert.deepEqual(target.databases, ["vanuatu"]);
  assert.equal(target.entry.server, "localhost");
  assert.equal(resolveTarget("dev", "vanuatu").database, "vanuatu");
});

test("resolveTarget defaults to the first database of an array", () => {
  writeEntries({ dev: { server: "localhost", database: ["vanuatu", "vanuatu_old", "vanuatu_new"] } });

  const target = resolveTarget();
  assert.equal(target.database, "vanuatu");
  assert.deepEqual(target.databases, ["vanuatu", "vanuatu_old", "vanuatu_new"]);
  assert.equal(resolveTarget(undefined, "vanuatu_new").database, "vanuatu_new");
});

test("resolveTarget ignores case but returns the configured spelling", () => {
  writeEntries({ dev: { server: "localhost", database: ["Vanuatu", "Vanuatu_Old"] } });

  assert.equal(resolveTarget("dev", "vanuatu_old").database, "Vanuatu_Old");
});

test("resolveTarget prefers an exact match over a case-insensitive one", () => {
  writeEntries({ dev: { server: "localhost", database: ["APP", "app"] } });

  assert.equal(resolveTarget("dev", "app").database, "app");
  assert.equal(resolveTarget("dev", "APP").database, "APP");
});

test("resolveTarget rejects an unlisted database and lists the available ones", () => {
  writeEntries({ dev: { server: "localhost", database: ["vanuatu", "vanuatu_old"], password: "secret-pw" } });

  assert.throws(
    () => resolveTarget("dev", "master"),
    (err: Error) =>
      /"master"/.test(err.message) &&
      /"dev"/.test(err.message) &&
      /vanuatu, vanuatu_old/.test(err.message) &&
      !err.message.includes("secret-pw")
  );
});

test("resolveTarget rejects invalid database settings", () => {
  for (const database of [undefined, [], "", " ", ["vanuatu", ""], ["vanuatu", 1], null]) {
    writeEntries({ dev: { server: "localhost", database } });
    assert.throws(() => resolveTarget(), /"dev".*"database"/, JSON.stringify(database));
  }
});

test("listConnections lists databases and marks an invalid environment as unavailable", () => {
  writeEntries({
    dev: { server: "localhost", database: ["vanuatu", "vanuatu_old"], readonly: false },
    single: { server: "localhost", database: "app" },
    broken: { server: "localhost", database: [] },
  });

  const [dev, single, broken] = listConnections();
  assert.equal(dev.database, "vanuatu");
  assert.deepEqual(dev.databases, ["vanuatu", "vanuatu_old"]);
  assert.equal(dev.available, true);
  assert.equal(single.database, "app");
  assert.deepEqual(single.databases, ["app"]);
  assert.equal(broken.env, "broken");
  assert.equal(broken.available, false);
  assert.deepEqual(broken.databases, []);
  assert.ok(!("database" in broken));
});

test("listConnections keeps valid environments when another one is not an object", () => {
  writeEntries({ missing: null, count: 1, list: [], dev: { server: "localhost", database: "app" } });

  const items = listConnections();
  assert.deepEqual(items.map((item) => [item.env, item.available]), [
    ["missing", false],
    ["count", false],
    ["list", false],
    ["dev", true],
  ]);
  for (const item of items.slice(0, 3)) {
    assert.deepEqual(item.databases, []);
    assert.ok(!("database" in item), item.env);
  }
  assert.equal(items[3].database, "app");
});
