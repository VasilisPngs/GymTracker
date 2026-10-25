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

test("refuses changes sent from another site", async () => {
  const env = environment();
  assert.equal((await api(worker, env, "/api/sync", { body: { mutations: [] }, headers: { "sec-fetch-site": "cross-site" } })).status, 403);
  assert.equal((await api(worker, env, "/api/sync", { body: { mutations: [] }, headers: { "sec-fetch-site": "same-origin" } })).status, 200);
});

test("sends a finished sign-in back to the app", async () => {
  const signin = await api(worker, environment(), "/api/signin", { method: "GET" });
  assert.equal(signin.status, 302);
  assert.equal(signin.headers.get("location"), "https://localhost/");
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

  const recorded = [];
  const down = async () => {
    throw new Error("D1 down");
  };
  const failing = {
    DB: {
      prepare: (sql) => ({
        first: down,
        bind: (...params) => ({ run: sql.startsWith("INSERT INTO errors") ? async () => recorded.push(params) : down })
      }),
      batch: down
    }
  };
  const again = context();
  await worker.scheduled({ scheduledTime: now, cron: "43 2 * * *" }, failing, again);
  await again.settle();
  assert.equal(recorded.length, 3);
  for (const params of recorded) {
    assert.equal(params[1], "cron");
    assert.equal(params[2], "D1 down");
  }
});

async function storedBackups(env) {
  const list = rows(env, "SELECT at, data FROM backups ORDER BY at");
  return Promise.all(
    list.map(async ({ at, data }) => ({ at, payload: JSON.parse(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"))).text()) }))
  );
}

test("the nightly job keeps a weekly compressed backup in the export format and only the last eight", async () => {
  const env = environment();
  const start = Date.UTC(2026, 9, 20, 2, 43);
  env.DB.sqlite.exec(`
    INSERT INTO exercises (id, name, muscle_group, settings, notes, rest_seconds, position, created_at, rev) VALUES ('e1', 'Bench press', 'g1', NULL, 'slow', 120, 0, 1, 1);
    INSERT INTO exercise_sets (id, exercise_id, position, weight_kg, reps, created_at, rev) VALUES ('s1', 'e1', 0, 80, 8, 2, 1);
    INSERT INTO workouts (id, program_id, title, started_at, finished_at, created_at, rev) VALUES ('w1', NULL, 'Push', 10, 20, 10, 1);
    INSERT INTO workout_exercises (id, workout_id, exercise_id, position, created_at, rev) VALUES ('we1', 'w1', 'e1', 0, 10, 1);
    INSERT INTO workout_sets (id, workout_exercise_id, position, weight_kg, reps, done_at, created_at, rev) VALUES ('ws1', 'we1', 0, 82.5, 6, 15, 11, 1);
    INSERT INTO prefs (id, value, rev) VALUES ('groups', '{"order":["g1"],"names":{"g1":"Chest"}}', 1);
  `);
  const run = async (at) => {
    const ctx = context();
    await worker.scheduled({ scheduledTime: at, cron: "43 2 * * *" }, env, ctx);
    await ctx.settle();
  };

  await run(start);
  await run(start + DAY);
  const [first, ...rest] = await storedBackups(env);
  assert.equal(rest.length, 0);
  assert.equal(first.at, start);
  assert.equal(first.payload.exportedAt, new Date(start).toISOString());
  assert.deepEqual(first.payload.data.exercises, [{ id: "e1", name: "Bench press", muscle_group: "g1", settings: null, notes: "slow", rest_seconds: 120, position: 0, created_at: 1 }]);
  assert.deepEqual(first.payload.data.workout_sets, [{ id: "ws1", workout_exercise_id: "we1", position: 0, weight_kg: 82.5, reps: 6, done_at: 15, created_at: 11 }]);
  assert.deepEqual(first.payload.data.programs, []);
  assert.deepEqual(first.payload.data.groups, { order: ["g1"], names: { g1: "Chest" } });
  assert.equal(first.payload.data.prefs, undefined);

  for (let day = 7; day <= 70; day += 7) await run(start + day * DAY);
  const kept = await storedBackups(env);
  assert.equal(kept.length, 8);
  assert.equal(kept[0].at, start + 21 * DAY);
  assert.equal(kept[7].at, start + 70 * DAY);
  assert.equal(rows(env, "SELECT COUNT(*) AS n FROM errors")[0].n, 0);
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
