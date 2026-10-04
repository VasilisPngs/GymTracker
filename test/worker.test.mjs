import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../src/index.js";
import { environment, context, api, rows } from "./helpers.mjs";

const DAY = 86400000;

test("answers unknown routes, wrong methods and broken JSON without touching the database", async () => {
  const env = environment();
  assert.equal((await api(worker, env, "/api/nothing")).status, 404);
  assert.equal((await api(worker, env, "/")).status, 404);
  assert.equal((await api(worker, env, "/api/sync", { method: "GET" })).status, 405);
  const broken = await api(worker, env, "/api/sync", { raw: "{not json" });
  assert.equal(broken.status, 400);
  assert.equal(broken.json.error, "invalid_json");
  assert.equal(rows(env, "SELECT COUNT(*) AS n FROM errors")[0].n, 0);
});

test("records client errors trimmed to size with a per-minute cap", async () => {
  const env = environment();
  assert.equal((await api(worker, env, "/api/report", { body: { message: "  " } })).status, 200);
  const long = "x".repeat(500);
  for (let index = 0; index < 25; index += 1) {
    await api(worker, env, "/api/report", { body: { kind: "rejection-with-a-long-kind", message: `${long} ${index}`, stack: "s".repeat(2000), route: "/exercise/1" }, headers: { "user-agent": "Probe/1.0" } });
  }
  const stored = rows(env, "SELECT kind, LENGTH(message) AS message, LENGTH(stack) AS stack, route, agent FROM errors");
  assert.equal(stored.length, 19);
  assert.deepEqual(stored[0], { kind: "rejection-with-a-lon", message: 300, stack: 1000, route: "/exercise/1", agent: "Probe/1.0" });
});

test("the nightly job keeps 30 days of errors and reports its own failures", async () => {
  const env = environment();
  const now = Date.now();
  env.DB.sqlite.prepare("INSERT INTO errors (at, kind, message) VALUES (?1, 'x', 'old'), (?2, 'x', 'new')").run(now - 31 * DAY, now - 29 * DAY);
  const ctx = context();
  await worker.scheduled({ scheduledTime: now, cron: "43 2 * * *" }, env, ctx);
  await ctx.settle();
  assert.deepEqual(rows(env, "SELECT message FROM errors"), [{ message: "new" }]);

  const failing = { DB: { prepare: () => ({ bind: () => ({ run: async () => { throw new Error("D1 down"); } }) }) } };
  const recorded = [];
  failing.DB.prepare = (sql) => ({ bind: (...params) => ({ run: async () => { if (sql.startsWith("DELETE")) throw new Error("D1 down"); recorded.push(params); } }) });
  const again = context();
  await worker.scheduled({ scheduledTime: now, cron: "43 2 * * *" }, failing, again);
  await again.settle();
  assert.equal(recorded.length, 1);
  assert.equal(recorded[0][1], "cron");
  assert.equal(recorded[0][2], "D1 down");
});

test("the worker only runs for the API and the cron is the nightly prune", () => {
  const config = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
  assert.deepEqual(config.assets.run_worker_first, ["/api/*"]);
  assert.equal(config.assets.directory, "./public");
  assert.deepEqual(config.triggers.crons, ["43 2 * * *"]);
});

test("the service worker shell lists every app file exactly once", () => {
  const sw = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
  const shell = [...sw.matchAll(/^\s+"(\/[^"]+)",?$/gm)].map((match) => match[1]);
  const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  const modules = [...html.matchAll(/href="(\/app\/[^"]+\.js)"/g)].map((match) => match[1]);
  assert.equal(new Set(shell).size, shell.length);
  for (const module of modules) assert.ok(shell.includes(module), module);
  for (const path of shell) assert.doesNotThrow(() => readFileSync(new URL(`../public${path === "/" ? "/index.html" : path}`, import.meta.url)), path);
});
