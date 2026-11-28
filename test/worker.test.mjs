import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import worker from "../src/index.js";
import { environment, context, api, rows } from "./helpers.mjs";

const logged = (t) => {
  const error = t.mock.method(console, "error", () => {});
  return () => error.mock.calls.map((call) => JSON.parse(call.arguments[0]).error);
};

const DAY = 86400000;

test("answers unknown routes, wrong methods and broken JSON without touching the database", async (t) => {
  const errors = logged(t);
  const env = environment();
  assert.equal((await api(worker, env, "/api/nothing")).status, 404);
  assert.equal((await api(worker, env, "/")).status, 404);
  assert.equal((await api(worker, env, "/api/sync", { method: "GET" })).status, 405);
  const broken = await api(worker, env, "/api/sync", { raw: "{not json" });
  assert.equal(broken.status, 400);
  assert.equal(broken.json.error, "invalid_json");
  assert.deepEqual(errors(), []);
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

test("logs client errors trimmed to size with a per-minute cap", async (t) => {
  const errors = logged(t);
  const env = environment();
  assert.equal((await api(worker, env, "/api/report", { body: { message: "  " } })).status, 200);
  const long = "x".repeat(500);
  for (let index = 0; index < 25; index += 1) {
    await api(worker, env, "/api/report", { body: { kind: "rejection-with-a-long-kind", message: `${long} ${index}`, stack: "s".repeat(2000), route: "/exercise/1" }, headers: { "user-agent": "Probe/1.0" } });
  }
  const stored = errors();
  assert.equal(stored.length, 19);
  assert.deepEqual({ ...stored[0], message: stored[0].message.length, stack: stored[0].stack.length }, { kind: "rejection-with-a-lon", message: 300, stack: 1000, route: "/exercise/1", agent: "Probe/1.0" });
});

test("the nightly job logs its own failures", async (t) => {
  const errors = logged(t);
  const down = async () => {
    throw new Error("D1 down");
  };
  const failing = { DB: { prepare: () => ({ first: down, bind: () => ({ run: down }) }), batch: down } };
  const ctx = context();
  await worker.scheduled({ scheduledTime: Date.now(), cron: "43 2 * * *" }, failing, ctx);
  await ctx.settle();
  assert.deepEqual(
    errors().map(({ kind, message, route }) => ({ kind, message, route })),
    [
      { kind: "cron", message: "D1 down", route: "/cron" },
      { kind: "cron", message: "D1 down", route: "/cron" }
    ]
  );
});

async function storedBackups(env) {
  const list = rows(env, "SELECT at, data FROM backups ORDER BY at");
  return Promise.all(
    list.map(async ({ at, data }) => ({ at, payload: JSON.parse(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"))).text()) }))
  );
}

test("the nightly job keeps a weekly compressed backup in the export format and only the last eight", async (t) => {
  const errors = logged(t);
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
  assert.deepEqual(errors(), []);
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

test("the page applies the stored theme before the stylesheet loads, under the key theme.js uses", () => {
  const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  const key = readFileSync(new URL("../public/app/theme.js", import.meta.url), "utf8").match(/const STORAGE_KEY = "([^"]+)"/)[1];
  const head = html.slice(0, html.indexOf('<link rel="stylesheet"'));
  assert.ok(head.includes(`localStorage.getItem("${key}")`));
  assert.ok(head.includes(`document.querySelector('meta[name="color-scheme"]').content = theme`));
});

test("the Content-Security-Policy allows the page's own inline scripts and no others", () => {
  const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  const policy = readFileSync(new URL("../public/_headers", import.meta.url), "utf8").match(/Content-Security-Policy: (.+)/)[1];
  const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => `'sha256-${createHash("sha256").update(match[1]).digest("base64")}'`);
  assert.equal(policy, `script-src 'self' ${hashes.join(" ")}; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; trusted-types sw; require-trusted-types-for 'script'`);
});

test("prototype property pathnames return 404 instead of 500", async () => {
  const env = environment();
  for (const path of ["/constructor", "/toString", "/__proto__"]) {
    assert.equal((await api(worker, env, path)).status, 404, path);
  }
});
