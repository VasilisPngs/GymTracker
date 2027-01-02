import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import worker from "../src/index.js";
import { environment, context, api, sync, exerciseRow, setRow, mutation, rows } from "./helpers.mjs";

const DAY = 86400000;
const ids = (list) => list.map((row) => row.id).sort();

const logged = (t) => {
  const error = t.mock.method(console, "error", () => {});
  return () => error.mock.calls.map((call) => JSON.parse(call.arguments[0]).error);
};

async function storedBackups(env) {
  const list = rows(env, "SELECT at, data FROM backups ORDER BY at");
  return Promise.all(
    list.map(async ({ at, data }) => ({ at, payload: JSON.parse(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"))).text()) }))
  );
}

test("stores a push under one new rev, updates in place, and hands changes back with cursors", async () => {
  const env = environment();
  const exercise = exerciseRow();
  const sets = [setRow(exercise.id), setRow(exercise.id, { position: 1 })];
  const first = await sync(worker, env, { mutations: [mutation("exercises", exercise), ...sets.map((set) => mutation("exercise_sets", set))] });
  assert.equal(first.status, 200);
  assert.deepEqual(first.json.changes.exercises.map((row) => [row.id, row.name, row.rev]), [[exercise.id, "Chest press", 1]]);
  assert.deepEqual(ids(first.json.changes.exercise_sets), ids(sets));
  assert.equal(first.json.hasMore, false);
  assert.equal(first.json.deletions, 1);

  const update = await sync(worker, env, { cursors: first.json.cursors, deletions: 1, mutations: [mutation("exercises", { ...exercise, name: "Incline press", rest_seconds: 90 })] });
  assert.deepEqual(rows(env, "SELECT name, rest_seconds, rev FROM exercises"), [{ name: "Incline press", rest_seconds: 90, rev: 2 }]);
  assert.deepEqual(update.json.changes.exercises.map((row) => [row.name, row.rev]), [["Incline press", 2]]);
  assert.equal(update.json.live, null);
});

test("deleting an exercise with its sets counts a deletion and tells stale clients what is still alive", async () => {
  const env = environment();
  const keep = exerciseRow();
  const gone = exerciseRow({ position: 1 });
  const goneSets = [setRow(gone.id), setRow(gone.id, { position: 1 })];
  const initial = await sync(worker, env, {
    mutations: [mutation("exercises", keep), mutation("exercises", gone), mutation("exercise_sets", setRow(keep.id)), ...goneSets.map((set) => mutation("exercise_sets", set))]
  });
  const idle = await sync(worker, env, { rev: initial.json.rev, deletions: initial.json.deletions, syncedAt: initial.json.syncedAt, mutations: [] });
  assert.equal(idle.json.upToDate, true);
  const removal = await sync(worker, env, {
    deletions: 1,
    mutations: [mutation("exercises", { id: gone.id, deleted_at: 1700000001000 }), ...goneSets.map((set) => mutation("exercise_sets", { id: set.id, deleted_at: 1700000001000 }))]
  });
  assert.equal(removal.json.deletions, 2);
  assert.deepEqual(rows(env, "SELECT id FROM exercises"), [{ id: keep.id }]);
  assert.deepEqual(removal.json.live.exercises, [keep.id]);
  assert.equal(removal.json.live.exercise_sets.length, 1);
  const incremental = await sync(worker, env, { rev: initial.json.rev, deletions: initial.json.deletions, syncedAt: initial.json.syncedAt, mutations: [] });
  assert.equal(incremental.json.live, null);
  assert.deepEqual(incremental.json.removed.exercises, [gone.id]);
  assert.deepEqual(incremental.json.removed.exercise_sets.toSorted(), ids(goneSets));
  assert.equal((await sync(worker, env, { deletions: 2, mutations: [] })).json.live, null);
});

test("rejects invalid or oversized pushes without corrupting valid rows", async (t) => {
  t.mock.method(console, "error", () => {});
  const env = environment();
  const good = exerciseRow();
  const response = await sync(worker, env, { mutations: [mutation("exercises", good), mutation("exercises", exerciseRow({ name: null })), { table: "nope", row: { id: "x" } }] });
  assert.equal(response.status, 200);
  assert.deepEqual(rows(env, "SELECT id FROM exercises"), [{ id: good.id }]);
  const over = await sync(worker, env, { mutations: Array.from({ length: 201 }, (_, index) => mutation("exercise_sets", setRow(good.id, { position: index }))) });
  assert.equal(over.status, 413);
  assert.equal(over.json.error, "too_many_mutations");
});

test("rejected stale upserts return the newer row without clearing tombstones", async () => {
  const env = environment();
  const newer = exerciseRow({ name: "Fresh", updated_at: 1700000002000 });
  const initial = await sync(worker, env, { mutations: [mutation("exercises", newer)] });
  assert.equal(initial.status, 200);
  env.DB.sqlite.prepare("INSERT INTO tombstones (table_name, id, deleted_at, recorded_at) VALUES ('exercises', ?1, 1700000001000, 1700000001000)").run(newer.id);

  const sibling = exerciseRow({ name: "Other", position: 1, updated_at: 1700000002000 });
  const stale = await sync(worker, env, {
    cursors: initial.json.cursors,
    deletions: initial.json.deletions,
    mutations: [mutation("exercises", { ...newer, name: "Stale", updated_at: 1700000001500 }), mutation("exercises", sibling)]
  });
  assert.equal(stale.status, 200);
  assert.deepEqual(
    rows(env, "SELECT id, name, updated_at FROM exercises ORDER BY position"),
    [
      { id: newer.id, name: "Fresh", updated_at: 1700000002000 },
      { id: sibling.id, name: "Other", updated_at: 1700000002000 }
    ]
  );
  assert.ok(stale.json.changes.exercises.some((row) => row.id === newer.id && row.name === "Fresh"));
  assert.deepEqual(rows(env, "SELECT id FROM tombstones"), [{ id: newer.id }]);
});

test("stale or raced deletes preserve newer rows without writing tombstones", async () => {
  const env = environment();
  const row = exerciseRow({ name: "Fresh", updated_at: 1700000005000 });
  const initial = await sync(worker, env, { mutations: [mutation("exercises", row)] });

  const staleDelete = await sync(worker, env, {
    cursors: initial.json.cursors,
    deletions: initial.json.deletions,
    mutations: [mutation("exercises", { id: row.id, deleted_at: 1700000004000 })]
  });
  assert.equal(staleDelete.status, 200);
  assert.deepEqual(rows(env, "SELECT id, name FROM exercises"), [{ id: row.id, name: "Fresh" }]);
  assert.deepEqual(rows(env, "SELECT id FROM tombstones"), []);
  assert.ok(staleDelete.json.changes.exercises.some((entry) => entry.id === row.id));

  const realBatch = env.DB.batch;
  let raced = false;
  env.DB.batch = async (statements) => {
    if (!raced && statements.some((s) => s && typeof s.all === "function") && statements.length > 2) {
      raced = true;
      env.DB.sqlite.prepare("UPDATE exercises SET name = 'Concurrent', updated_at = 1700000009000 WHERE id = ?1").run(row.id);
    }
    return realBatch(statements);
  };
  await sync(worker, env, {
    cursors: initial.json.cursors,
    deletions: initial.json.deletions,
    mutations: [mutation("exercises", { id: row.id, deleted_at: 1700000006000 })]
  });
  env.DB.batch = realBatch;
  assert.equal(raced, true);
  assert.deepEqual(rows(env, "SELECT id, name, updated_at FROM exercises"), [{ id: row.id, name: "Concurrent", updated_at: 1700000009000 }]);
  assert.deepEqual(rows(env, "SELECT id FROM tombstones"), []);
});

test("sweep atomically cascades stale and orphan rows into tombstones without bumping rev on no-op", async (t) => {
  const errors = logged(t);
  const env = environment();
  const runAt = Date.UTC(2026, 10, 20, 2, 43);
  const old = runAt - 10 * DAY;
  env.DB.sqlite.exec(`
    INSERT INTO exercises (id, name, muscle_group, settings, notes, rest_seconds, position, created_at, rev, updated_at) VALUES ('e1', 'Row', 'g1', NULL, NULL, 120, 0, 1, 1, 1);
    INSERT INTO exercise_sets (id, exercise_id, position, weight_kg, reps, created_at, rev, updated_at) VALUES ('es-orphan', 'missing-ex', 0, 50, 10, 1, 1, 1);
    INSERT INTO workouts (id, program_id, title, started_at, finished_at, created_at, rev, updated_at) VALUES ('w-stale', NULL, 'Old', ${old}, ${old}, ${old}, 1, 1);
    INSERT INTO workout_exercises (id, workout_id, exercise_id, position, created_at, rev, updated_at) VALUES ('we-stale', 'w-stale', 'e1', 0, ${old}, 1, 1);
    INSERT INTO workout_sets (id, workout_exercise_id, position, weight_kg, reps, done_at, created_at, rev, updated_at) VALUES ('ws-stale', 'we-stale', 0, 50, 10, NULL, ${old}, 1, 1);
    UPDATE sync_rev SET value = 1, deletions = 1 WHERE id = 1;
  `);
  const run = async (at) => {
    const ctx = context();
    await worker.scheduled({ scheduledTime: at, cron: "43 2 * * *" }, env, ctx);
    await ctx.settle();
  };

  await run(runAt);
  assert.deepEqual(rows(env, "SELECT id FROM exercise_sets"), []);
  assert.deepEqual(rows(env, "SELECT id FROM workout_sets"), []);
  assert.deepEqual(rows(env, "SELECT id FROM workout_exercises"), []);
  assert.deepEqual(rows(env, "SELECT id FROM workouts"), []);
  assert.deepEqual(rows(env, "SELECT value, deletions FROM sync_rev"), [{ value: 2, deletions: 2 }]);
  assert.deepEqual(
    rows(env, "SELECT table_name, id, rev FROM tombstones ORDER BY table_name, id"),
    [
      { table_name: "exercise_sets", id: "es-orphan", rev: 2 },
      { table_name: "workout_exercises", id: "we-stale", rev: 2 },
      { table_name: "workout_sets", id: "ws-stale", rev: 2 },
      { table_name: "workouts", id: "w-stale", rev: 2 }
    ]
  );

  const pulled = await sync(worker, env, { rev: 1, deletions: 1, syncedAt: Date.now() - 60000, mutations: [] });
  assert.deepEqual(pulled.json.removed, {
    exercise_sets: ["es-orphan"],
    workout_exercises: ["we-stale"],
    workout_sets: ["ws-stale"],
    workouts: ["w-stale"]
  });

  await run(runAt + DAY);
  assert.deepEqual(rows(env, "SELECT value, deletions FROM sync_rev"), [{ value: 2, deletions: 2 }]);
  assert.deepEqual(errors(), []);
});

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
  assert.deepEqual(first.payload.data.groups, { order: ["g1"], names: { g1: "Chest" } });

  for (let day = 7; day <= 70; day += 7) await run(start + day * DAY);
  const kept = await storedBackups(env);
  assert.equal(kept.length, 8);
  assert.equal(kept[0].at, start + 21 * DAY);
  assert.equal(kept[7].at, start + 70 * DAY);
  assert.deepEqual(errors(), []);
});

test("refuses changes sent from another site", async () => {
  const env = environment();
  assert.equal((await api(worker, env, "/api/sync", { body: { mutations: [] }, headers: { "sec-fetch-site": "cross-site" } })).status, 403);
  assert.equal((await api(worker, env, "/api/sync", { body: { mutations: [] }, headers: { "sec-fetch-site": "same-origin" } })).status, 200);
});

test("the service worker shell lists every app file exactly once", () => {
  const sw = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
  const shell = [...sw.matchAll(/^\s+"(\/[^"]+)",?$/gm)].map((match) => match[1]);
  const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  const modules = [...html.matchAll(/(?:href|src)="(\/app\/[^"]+\.js)"/g)].map((match) => match[1]);
  assert.equal(new Set(shell).size, shell.length);
  for (const module of modules) assert.ok(shell.includes(module), module);
  for (const path of shell) assert.doesNotThrow(() => readFileSync(new URL(`../public${path === "/" ? "/index.html" : path}`, import.meta.url)), path);
});

test("the Content-Security-Policy allows the page's own inline scripts and no others", () => {
  const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  const policy = readFileSync(new URL("../public/_headers", import.meta.url), "utf8").match(/Content-Security-Policy: (.+)/)[1];
  const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => `'sha256-${createHash("sha256").update(match[1]).digest("base64")}'`);
  assert.equal(
    policy,
    `default-src 'self'; script-src 'self' ${hashes.join(" ")}; style-src 'self'; font-src 'self'; img-src 'self' data:; media-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; form-action 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; trusted-types sw; require-trusted-types-for 'script'`
  );
});
