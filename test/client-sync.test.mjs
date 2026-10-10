import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { environment, context, sync as otherDevice, exerciseRow, setRow, mutation, rows } from "./helpers.mjs";

Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true, writable: true });
globalThis.document = { visibilityState: "visible", addEventListener() {} };

const db = await import("../public/app/db.js");
const client = await import("../public/app/sync.js");
const store = await import("../public/app/store.js");

let env;
let ctx;
let hooks;
const calls = [];

globalThis.fetch = async (path, init = {}) => {
  calls.push(path);
  if (hooks.before) await hooks.before();
  if (hooks.respond) return hooks.respond();
  const { signal, cache, ...rest } = init;
  const response = await worker.fetch(new Request(`https://localhost${path}`, rest), env, ctx);
  await ctx.settle();
  return response;
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function reset() {
  env = environment();
  ctx = context();
  hooks = {};
  calls.length = 0;
  navigator.onLine = true;
  await db.readAll("exercises");
  await new Promise((resolve, reject) => {
    const request = indexedDB.open("gymnotes");
    request.onsuccess = () => {
      const connection = request.result;
      const tx = connection.transaction([...connection.objectStoreNames], "readwrite");
      for (const name of connection.objectStoreNames) tx.objectStore(name).clear();
      tx.oncomplete = () => {
        connection.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
    request.onerror = () => reject(request.error);
  });
}

async function settled() {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    if ((await db.countOutbox()) === 0 && client.getSyncState().status === "idle") return;
    await sleep(10);
  }
  throw new Error("sync did not settle");
}

const local = (table) => db.readAll(table);
const count = (table) => rows(env, `SELECT COUNT(*) AS n FROM ${table}`)[0].n;
const write = (table, row) => db.writeRows([{ table, row }]);

test("pushes a large import parents first so the server keeps every set", async () => {
  await reset();
  const exercise = exerciseRow();
  const sets = Array.from({ length: 150 }, (_, index) => setRow(exercise.id, { position: index }));
  await db.writeRows([{ table: "exercises", row: exercise }, ...sets.map((row) => ({ table: "exercise_sets", row }))]);
  await client.requestSync();
  await settled();
  assert.equal(count("exercises"), 1);
  assert.equal(count("exercise_sets"), 150);
  assert.equal((await local("exercise_sets")).length, 150);
  assert.equal(calls.length, 2);
});

test("keeps an edit made while its previous version was in flight and pushes it next", async () => {
  await reset();
  const exercise = exerciseRow({ name: "First" });
  await write("exercises", exercise);
  hooks.before = async () => {
    hooks.before = null;
    await sleep(3);
    await write("exercises", { ...exercise, name: "Second" });
  };
  await client.requestSync();
  await settled();
  assert.deepEqual(rows(env, "SELECT name FROM exercises"), [{ name: "Second" }]);
  assert.equal((await local("exercises"))[0].name, "Second");
});

test("a pull never overwrites a change that is still waiting to be pushed", async () => {
  await reset();
  const exercise = exerciseRow({ name: "Mine" });
  await write("exercises", exercise);
  assert.equal(await db.applyRemote({ exercises: [{ ...exercise, name: "Theirs", rev: 7 }] }), 0);
  assert.equal((await local("exercises"))[0].name, "Mine");
  const { items } = await db.listOutbox(10);
  await db.clearOutbox(items);
  assert.equal(await db.applyRemote({ exercises: [{ ...exercise, name: "Theirs", rev: 7 }] }), 1);
  assert.equal((await local("exercises"))[0].name, "Theirs");
});

test("pruning against the server's live list spares rows that are still queued", async () => {
  await reset();
  const kept = exerciseRow();
  const gone = exerciseRow();
  await db.writeRows([{ table: "exercises", row: kept }, { table: "exercises", row: gone }]);
  await client.requestSync();
  await settled();
  const queued = exerciseRow();
  await write("exercises", queued);
  const result = await db.prune({ exercises: [kept.id], exercise_sets: [] });
  assert.equal(result.removed, 1);
  assert.deepEqual((await local("exercises")).map((row) => row.id).sort(), [kept.id, queued.id].sort());
});

test("deleting locally removes the exercise and its sets everywhere after the push", async () => {
  await reset();
  const exercise = exerciseRow();
  const sets = [setRow(exercise.id), setRow(exercise.id, { position: 1 })];
  await db.writeRows([{ table: "exercises", row: exercise }, ...sets.map((row) => ({ table: "exercise_sets", row }))]);
  await client.requestSync();
  await settled();
  const stamp = Date.now();
  await db.writeRows([
    { table: "exercises", row: { ...exercise, deleted_at: stamp } },
    ...sets.map((row) => ({ table: "exercise_sets", row: { ...row, deleted_at: stamp } }))
  ]);
  await client.requestSync();
  await settled();
  assert.equal(count("exercises"), 0);
  assert.equal(count("exercise_sets"), 0);
  assert.equal((await local("exercises")).length, 0);
  assert.equal((await local("exercise_sets")).length, 0);
});

test("a deletion made on another device removes the local copy on the next sync", async () => {
  await reset();
  const exercise = exerciseRow();
  await db.writeRows([{ table: "exercises", row: exercise }, { table: "exercise_sets", row: setRow(exercise.id) }]);
  await client.requestSync();
  await settled();
  const deletions = await db.getMeta("deletions", null);
  await otherDevice(worker, env, { deletions, mutations: [mutation("exercises", { id: exercise.id, deleted_at: 1 })] });
  await client.requestSync();
  await settled();
  assert.equal((await local("exercises")).length, 0);
  assert.equal((await local("exercise_sets")).length, 0);
  assert.equal(await db.getMeta("deletions", null), deletions + 1);
});

test("a fresh device pulls everything in pages and remembers where it stopped", async () => {
  await reset();
  const exercise = exerciseRow();
  const sets = Array.from({ length: 450 }, (_, index) => setRow(exercise.id, { position: index }));
  let cursor = 0;
  for (const size of [199, 200, 51]) {
    const slice = sets.slice(cursor, cursor + size);
    const parent = cursor === 0 ? [mutation("exercises", exercise)] : [];
    await otherDevice(worker, env, { mutations: [...parent, ...slice.map((row) => mutation("exercise_sets", row))] });
    cursor += size;
  }
  await client.requestSync();
  await settled();
  assert.equal((await local("exercises")).length, 1);
  assert.equal((await local("exercise_sets")).length, 450);
  const cursors = await db.getMeta("cursors", {});
  assert.equal(cursors.exercise_sets.rev, 3);
  assert.equal(calls.length, 2);
});

test("an expired session or no network keeps the queue and says so", async () => {
  await reset();
  await write("exercises", exerciseRow());
  hooks.respond = () => new Response("", { status: 403 });
  await client.requestSync();
  assert.equal(client.getSyncState().status, "auth");
  assert.equal(await db.countOutbox(), 1);
  assert.equal(count("exercises"), 0);
  hooks.respond = null;
  navigator.onLine = false;
  calls.length = 0;
  await client.requestSync();
  assert.equal(client.getSyncState().status, "offline");
  assert.equal(calls.length, 0);
  navigator.onLine = true;
  await client.requestSync();
  await settled();
  assert.equal(count("exercises"), 1);
});

test("a backup holds exactly what the import reads and restores a fresh device", async () => {
  await reset();
  const mine = exerciseRow({ name: "Mine" });
  const theirs = exerciseRow({ name: "Theirs" });
  const sets = [setRow(mine.id), setRow(mine.id, { position: 1 })];
  await db.writeRows([{ table: "exercises", row: mine }, ...sets.map((row) => ({ table: "exercise_sets", row })), { table: "exercise_sets", row: setRow(mine.id, { position: 2, deleted_at: 5 }) }]);
  await db.applyRemote({ exercises: [{ ...theirs, rev: 3 }] });
  const file = await store.exportData();
  assert.equal(file.data.exercises.length, 2);
  assert.equal(file.data.exercise_sets.length, 2);
  for (const row of file.data.exercises) assert.deepEqual(Object.keys(row), ["id", "name", "muscle_group", "settings", "notes", "rest_seconds", "position", "created_at"]);
  for (const row of file.data.exercise_sets) assert.deepEqual(Object.keys(row), ["id", "exercise_id", "position", "weight_kg", "reps", "done_at", "created_at"]);
  await reset();
  await store.initStore();
  const plan = store.planImport(JSON.parse(JSON.stringify(file)));
  assert.deepEqual(plan.counts, { exercises: 2, sets: 2 });
  await store.applyImport(plan);
  assert.equal(store.planImport(file).entries.length, 0);
  await client.requestSync();
  await settled();
  assert.equal(count("exercises"), 2);
  assert.equal(count("exercise_sets"), 2);
  assert.deepEqual(rows(env, "SELECT name FROM exercises ORDER BY name"), [{ name: "Mine" }, { name: "Theirs" }]);
});

test("a custom muscle group order reaches the server and resetting it brings back the default everywhere", async () => {
  await reset();
  await store.initStore();
  assert.deepEqual(store.groupOrder(), store.MUSCLE_GROUPS);
  const custom = ["Cardio", ...store.MUSCLE_GROUPS.filter((group) => group !== "Cardio")];
  await store.setGroupOrder(custom);
  assert.deepEqual(store.groupOrder(), custom);
  assert.equal(store.defaultGroups(), false);
  await client.requestSync();
  await settled();
  assert.deepEqual(rows(env, "SELECT id, value FROM prefs"), [{ id: "groups", value: JSON.stringify({ order: custom, names: {} }) }]);
  await store.setGroupOrder(store.MUSCLE_GROUPS);
  assert.deepEqual(store.groupOrder(), store.MUSCLE_GROUPS);
  assert.equal(store.defaultGroups(), true);
  await client.requestSync();
  await settled();
  assert.equal(count("prefs"), 0);
});

test("muscle groups can be added and deleted, and deleting one removes its exercises everywhere", async () => {
  await reset();
  await store.initStore();
  const id = await store.addGroup("  Kettlebell ");
  assert.equal(store.groupName(id), "Kettlebell");
  assert.equal(await store.addGroup("kettlebell"), id);
  assert.equal(await store.addGroup("chest"), "Chest");
  assert.deepEqual(store.groupOrder(), [...store.MUSCLE_GROUPS, id]);
  assert.equal(store.defaultGroups(), true);
  const swing = await store.createExercise("Swing", id);
  await store.createExercise("Press", "Chest");
  assert.deepEqual(store.groupsInUse(), ["Chest", id]);
  await store.deleteGroup("Neck");
  assert.equal(store.groupOrder().includes("Neck"), false);
  assert.equal(store.defaultGroups(), false);
  assert.equal(await store.addGroup("Neck"), "Neck");
  assert.deepEqual(store.groupOrder().slice(-2), [id, "Neck"]);
  await store.resetGroups();
  assert.deepEqual(store.groupOrder(), [...store.MUSCLE_GROUPS, id]);
  await client.requestSync();
  await settled();
  assert.equal(count("exercises"), 2);
  assert.equal(store.groupSize(id), 1);
  await store.deleteGroup(id);
  assert.equal(store.exercise(swing.id), null);
  assert.equal(store.setsOf(swing.id).length, 0);
  assert.deepEqual(store.groupOrder(), store.MUSCLE_GROUPS);
  await client.requestSync();
  await settled();
  assert.deepEqual(rows(env, "SELECT name FROM exercises"), [{ name: "Press" }]);
  assert.equal(count("exercise_sets"), 1);
  assert.equal(count("prefs"), 0);
});

test("a backup carries custom muscle groups to a fresh device", async () => {
  await reset();
  await store.initStore();
  const id = await store.addGroup("Grip");
  await store.createExercise("Hang", id);
  const file = JSON.parse(JSON.stringify(await store.exportData()));
  await reset();
  await store.initStore();
  assert.deepEqual(store.groupOrder(), store.MUSCLE_GROUPS);
  await store.applyImport(store.planImport(file));
  assert.deepEqual(store.groupOrder(), [...store.MUSCLE_GROUPS, id]);
  assert.equal(store.groupName(id), "Grip");
  assert.deepEqual(store.groupsInUse(), [id]);
});
