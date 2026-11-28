import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { environment, context, sync as otherDevice, exerciseRow, setRow, mutation, rows } from "./helpers.mjs";

Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true, writable: true });
globalThis.document = { visibilityState: "visible", addEventListener() {} };
globalThis.addEventListener = () => {};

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

async function until(check) {
  for (let attempt = 0; attempt < 300; attempt += 1) {
    if (check()) return;
    await sleep(10);
  }
  throw new Error("condition not reached");
}

async function reset() {
  env = environment();
  ctx = context();
  hooks = {};
  calls.length = 0;
  navigator.onLine = true;
  await db.readAll("exercises");
  await new Promise((resolve, reject) => {
    const request = indexedDB.open("gymtracker");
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
  const set = setRow(exercise.id);
  await db.writeRows([{ table: "exercises", row: exercise }, { table: "exercise_sets", row: set }]);
  await client.requestSync();
  await settled();
  const deletions = await db.getMeta("deletions", null);
  await otherDevice(worker, env, { deletions, mutations: [mutation("exercises", { id: exercise.id, deleted_at: 1 }), mutation("exercise_sets", { id: set.id, deleted_at: 1 })] });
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

test("the server's weekly backup holds the same file as the app's own export", async () => {
  await reset();
  const mine = exerciseRow({ name: "Mine" });
  await db.writeRows([
    { table: "exercises", row: mine },
    { table: "exercise_sets", row: setRow(mine.id) },
    { table: "prefs", row: { id: "groups", value: JSON.stringify({ order: ["Chest"], names: { Chest: "Chest" } }), deleted_at: null } }
  ]);
  await client.requestSync();
  await settled();
  await store.initStore();
  const file = await store.exportData();
  const job = context();
  await worker.scheduled({ scheduledTime: Date.parse(file.exportedAt), cron: "43 2 * * *" }, env, job);
  await job.settle();
  const [{ data }] = rows(env, "SELECT data FROM backups");
  const backup = JSON.parse(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
  assert.equal(file.data.exercises.length, 1);
  assert.deepEqual(backup, JSON.parse(JSON.stringify(file)));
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
  for (const row of file.data.exercise_sets) assert.deepEqual(Object.keys(row), ["id", "exercise_id", "position", "weight_kg", "reps", "created_at"]);
  await reset();
  await store.initStore();
  const plan = store.planImport(JSON.parse(JSON.stringify(file)));
  assert.deepEqual(plan.counts, { exercises: 2, sets: 2, programs: 0, workouts: 0 });
  await store.applyImport(plan);
  assert.equal(store.planImport(file).entries.length, 0);
  await client.requestSync();
  await settled();
  assert.equal(count("exercises"), 2);
  assert.equal(count("exercise_sets"), 2);
  assert.deepEqual(rows(env, "SELECT name FROM exercises ORDER BY name"), [{ name: "Mine" }, { name: "Theirs" }]);
});

test("a fresh install has no muscle groups and their order reaches the server", async () => {
  await reset();
  await store.initStore();
  assert.deepEqual(store.groupOrder(), []);
  const back = await store.addGroup("Back");
  const chest = await store.addGroup("Chest");
  await store.setGroupOrder([chest, back]);
  assert.deepEqual(store.groupOrder(), [chest, back]);
  await client.requestSync();
  await settled();
  assert.deepEqual(rows(env, "SELECT id, value FROM prefs"), [{ id: "groups", value: JSON.stringify({ order: [chest, back], names: { [chest]: "Chest", [back]: "Back" } }) }]);
});

test("muscle groups can be added and deleted, and deleting one removes its exercises everywhere", async () => {
  await reset();
  await store.initStore();
  const id = await store.addGroup("  Kettlebell ");
  assert.equal(store.groupName(id), "Kettlebell");
  assert.equal(await store.addGroup("kettlebell"), id);
  const chest = await store.addGroup("Chest");
  assert.deepEqual(store.groupOrder(), [id, chest]);
  const swing = await store.createExercise("Swing", id);
  await store.createExercise("Press", chest);
  assert.deepEqual(store.groupsInUse(), [id, chest]);
  await client.requestSync();
  await settled();
  assert.equal(count("exercises"), 2);
  assert.equal(store.exercisesIn(id).length, 1);
  await store.deleteGroup(id);
  assert.equal(store.exercise(swing.id), null);
  assert.equal(store.setsOf(swing.id).length, 0);
  assert.deepEqual(store.groupOrder(), [chest]);
  await client.requestSync();
  await settled();
  assert.deepEqual(rows(env, "SELECT name FROM exercises"), [{ name: "Press" }]);
  assert.equal(count("exercise_sets"), 1);
  assert.deepEqual(rows(env, "SELECT value FROM prefs"), [{ value: JSON.stringify({ order: [chest], names: { [chest]: "Chest" } }) }]);
});

test("a muscle group can be renamed everywhere, but not to another group's name", async () => {
  await reset();
  await store.initStore();
  const chest = await store.addGroup("Chest");
  const back = await store.addGroup("Back");
  await store.renameGroup(chest, " Pecs ");
  assert.equal(store.groupName(chest), "Pecs");
  assert.equal(store.groupNameTaken("back", chest), true);
  assert.equal(store.groupNameTaken("pecs", chest), false);
  await store.renameGroup(chest, "back");
  assert.equal(store.groupName(chest), "Pecs");
  await client.requestSync();
  await settled();
  assert.deepEqual(rows(env, "SELECT value FROM prefs"), [{ value: JSON.stringify({ order: [chest, back], names: { [chest]: "Pecs", [back]: "Back" } }) }]);
});

test("a backup carries muscle groups to a fresh device", async () => {
  await reset();
  await store.initStore();
  const id = await store.addGroup("Grip");
  await store.createExercise("Hang", id);
  const file = JSON.parse(JSON.stringify(await store.exportData()));
  await reset();
  await store.initStore();
  assert.deepEqual(store.groupOrder(), []);
  await store.applyImport(store.planImport(file));
  assert.deepEqual(store.groupOrder(), [id]);
  assert.equal(store.groupName(id), "Grip");
  assert.deepEqual(store.groupsInUse(), [id]);
});

async function training() {
  await reset();
  await store.initStore();
  const press = await store.createExercise("Press", "Chest");
  const row = await store.createExercise("Row", "Back");
  await store.updateSet(store.setsOf(press.id)[0].id, { weight_kg: 60, reps: 10 });
  await store.addSet(press.id);
  await store.addSet(press.id);
  const program = await store.createProgram("Chest day");
  await store.addToProgram(program.id, press.id);
  await store.addToProgram(program.id, row.id);
  return { press, row, program };
}

test("a program starts a workout with each card's numbers and finishing turns the card into the ticked sets", async () => {
  const { press, row, program } = await training();
  const workout = await store.startWorkout(program.id);
  assert.equal(store.activeWorkout().id, workout.id);
  assert.equal(workout.title, "Chest day");
  const items = store.workoutItems(workout.id);
  assert.deepEqual(items.map((item) => item.exercise_id), [press.id, row.id]);
  const sets = store.workoutSets(items[0].id);
  assert.deepEqual(sets.map((set) => [set.weight_kg, set.reps, set.done_at]), [[60, 10, null], [60, 10, null], [60, 10, null]]);
  await store.updateWorkoutSet(sets[0].id, { weight_kg: 62.5 });
  assert.equal(await store.toggleWorkoutSet(sets[0].id), true);
  assert.equal(await store.toggleWorkoutSet(sets[1].id), true);
  await store.addWorkoutSet(items[1].id);
  assert.equal(await store.startWorkout(program.id).then((again) => again.id), workout.id);
  assert.equal(await store.finishWorkout(workout.id), "finished");
  assert.equal(store.activeWorkout(), null);
  assert.deepEqual(store.setsOf(press.id).map((set) => [set.weight_kg, set.reps]), [[62.5, 10], [60, 10]]);
  assert.deepEqual(store.workoutItems(workout.id).map((item) => item.exercise_id), [press.id]);
  assert.equal(store.workoutSets(store.workoutItems(workout.id)[0].id).length, 2);
  assert.deepEqual(store.exerciseProgress().map((entry) => entry.exercise.id), [press.id]);
  assert.deepEqual(store.workoutHistory().map((session) => session.workout.program_id), [program.id]);
  await client.requestSync();
  await settled();
  assert.equal(count("workouts"), 1);
  assert.equal(count("workout_exercises"), 1);
  assert.equal(count("workout_sets"), 2);
  assert.deepEqual(rows(env, `SELECT weight_kg FROM exercise_sets WHERE exercise_id = '${press.id}' ORDER BY position`), [{ weight_kg: 62.5 }, { weight_kg: 60 }]);
});

test("a free workout writes its number of sets, kilograms and reps to the card, and the next workout starts from them", async () => {
  const { press } = await training();
  const log = async (change) => {
    const workout = await store.startWorkout();
    await store.addToWorkout(workout.id, press.id);
    const item = store.workoutItems(workout.id)[0];
    const started = store.workoutSets(item.id).map((set) => [set.weight_kg, set.reps]);
    await change(item);
    for (const set of store.workoutSets(item.id)) await store.toggleWorkoutSet(set.id);
    assert.equal(await store.finishWorkout(workout.id), "finished");
    return started;
  };
  await log(async (item) => {
    const [first, second, third] = store.workoutSets(item.id);
    await store.deleteWorkoutSet(third.id);
    await store.updateWorkoutSet(first.id, { weight_kg: 65, reps: 8 });
    await store.updateWorkoutSet(second.id, { weight_kg: 62.5, reps: 9 });
  });
  assert.deepEqual(store.setsOf(press.id).map((set) => [set.weight_kg, set.reps]), [[65, 8], [62.5, 9]]);
  const started = await log(async (item) => {
    await store.addWorkoutSet(item.id);
    await store.addWorkoutSet(item.id);
    await store.updateWorkoutSet(store.workoutSets(item.id)[3].id, { weight_kg: 50, reps: 12 });
  });
  assert.deepEqual(started, [[65, 8], [62.5, 9]]);
  assert.deepEqual(store.setsOf(press.id).map((set) => [set.position, set.weight_kg, set.reps]), [[0, 65, 8], [1, 62.5, 9], [2, 62.5, 9], [3, 50, 12]]);
  await client.requestSync();
  await settled();
  assert.deepEqual(rows(env, `SELECT position, weight_kg, reps FROM exercise_sets WHERE exercise_id = '${press.id}' ORDER BY position`), [
    { position: 0, weight_kg: 65, reps: 8 },
    { position: 1, weight_kg: 62.5, reps: 9 },
    { position: 2, weight_kg: 62.5, reps: 9 },
    { position: 3, weight_kg: 50, reps: 12 }
  ]);
});

test("a workout with nothing ticked is thrown away and a forgotten one closes at its last tick", async () => {
  const { press } = await training();
  const empty = await store.startWorkout();
  assert.equal(await store.finishWorkout(empty.id), "discarded");
  assert.equal(store.workout(empty.id), null);
  const forgotten = await store.startWorkout();
  await store.addToWorkout(forgotten.id, press.id);
  const set = store.workoutSets(store.workoutItems(forgotten.id)[0].id)[0];
  await store.toggleWorkoutSet(set.id);
  const tick = store.workoutSets(store.workoutItems(forgotten.id)[0].id)[0].done_at;
  const realNow = Date.now;
  Date.now = () => realNow() + 13 * 3600000;
  try {
    assert.equal(store.activeWorkout(), null);
    const fresh = await store.startWorkout();
    assert.notEqual(fresh.id, forgotten.id);
    assert.equal(store.workout(forgotten.id).finished_at, null);
    await client.requestSync();
    await until(() => store.workout(forgotten.id).finished_at);
    assert.equal(store.workout(forgotten.id).finished_at, tick);
  } finally {
    Date.now = realNow;
  }
});

test("a forgotten workout closes only after a sync, so sets ticked on another device survive", async () => {
  const { press, program } = await training();
  const workout = await store.startWorkout(program.id);
  const item = store.workoutItems(workout.id).find((entry) => entry.exercise_id === press.id);
  const [first, second, third] = store.workoutSets(item.id);
  await store.toggleWorkoutSet(first.id);
  await client.requestSync();
  await settled();
  const tick = Date.now();
  await otherDevice(worker, env, {
    mutations: [
      mutation("workout_sets", { ...second, done_at: tick }),
      mutation("workout_sets", { ...third, done_at: tick }),
      mutation("workouts", { ...store.workout(workout.id), finished_at: tick })
    ]
  });
  const realNow = Date.now;
  Date.now = () => realNow() + 13 * 3600000;
  try {
    await store.initStore();
    assert.equal(store.workout(workout.id).finished_at, null);
    await client.requestSync();
    await until(() => store.workout(workout.id).finished_at);
    await settled();
  } finally {
    Date.now = realNow;
  }
  assert.ok(store.workout(workout.id).finished_at);
  await until(() => store.workoutSets(item.id).filter((set) => set.done_at).length === 3);
  assert.equal(rows(env, `SELECT COUNT(*) AS n FROM workout_sets WHERE workout_exercise_id = '${item.id}' AND done_at IS NOT NULL`)[0].n, 3);
});

test("stats count only finished work per muscle group and follow an exercise's best set", async () => {
  const { press, row, program } = await training();
  const workout = await store.startWorkout(program.id);
  const [first, second] = store.workoutItems(workout.id);
  for (const set of store.workoutSets(first.id)) await store.toggleWorkoutSet(set.id);
  await store.updateWorkoutSet(store.workoutSets(second.id)[0].id, { weight_kg: 50, reps: 12 });
  await store.toggleWorkoutSet(store.workoutSets(second.id)[0].id);
  assert.equal(store.recentBreakdown().current.sets, 0);
  await store.finishWorkout(workout.id);
  const { current, baseline } = store.recentBreakdown();
  assert.deepEqual(current, { workouts: 1, sets: 4, byGroup: { Chest: 3, Back: 1 } });
  assert.equal(baseline, null);
  const progress = store.exerciseProgress();
  assert.deepEqual(progress.map((entry) => entry.exercise.id).sort(), [press.id, row.id].sort());
  const rowProgress = progress.find((entry) => entry.exercise.id === row.id);
  assert.equal(rowProgress.sessions.length, 1);
  assert.equal(rowProgress.sessions[0].value, 50);
  assert.deepEqual([rowProgress.sessions[0].best.weight_kg, rowProgress.sessions[0].best.reps], [50, 12]);
  await store.deleteExercise(row.id);
  assert.deepEqual(store.programItems(program.id).map((item) => item.exercise_id), [press.id]);
  assert.deepEqual(store.recentBreakdown().current, { workouts: 1, sets: 3, byGroup: { Chest: 3 } });
  assert.equal(store.exerciseProgress().length, 1);
  await client.requestSync();
  await settled();
  assert.equal(count("program_exercises"), 1);
  assert.equal(count("workout_exercises"), 1);
});

test("history lists finished workouts newest first, a correction changes stats but not the card, and a delete removes it", async () => {
  const { press, program } = await training();
  const realNow = Date.now;
  const finish = async (offset) => {
    Date.now = () => realNow() - offset;
    const workout = await store.startWorkout(program.id);
    const item = store.workoutItems(workout.id).find((entry) => entry.exercise_id === press.id);
    await store.toggleWorkoutSet(store.workoutSets(item.id)[0].id);
    await store.finishWorkout(workout.id);
    return workout;
  };
  let older;
  let newer;
  try {
    older = await finish(2 * 86400000);
    newer = await finish(86400000);
  } finally {
    Date.now = realNow;
  }
  assert.equal(store.activeWorkout(), null);
  assert.deepEqual(store.workoutHistory().map((session) => session.workout.id), [newer.id, older.id]);
  const record = store.finishedWorkout(older.id);
  assert.equal(record.entries.length, 1);
  assert.equal(record.entries[0].exercise.id, press.id);
  const card = store.setsOf(press.id).map((set) => [set.weight_kg, set.reps]);
  await store.updateWorkoutSet(record.entries[0].sets[0].id, { weight_kg: 100 });
  const sessions = store.exerciseProgress().find((entry) => entry.exercise.id === press.id).sessions;
  assert.deepEqual(sessions.map((session) => session.workout), [older.id, newer.id]);
  assert.equal(sessions[0].value, 100);
  assert.deepEqual(store.setsOf(press.id).map((set) => [set.weight_kg, set.reps]), card);
  await store.discardWorkout(older.id);
  assert.equal(store.finishedWorkout(older.id), null);
  assert.deepEqual(store.workoutHistory().map((session) => session.workout.id), [newer.id]);
  await client.requestSync();
  await settled();
  assert.equal(count("workouts"), 1);
});

test("a free workout starts its clock when the first exercise is added", async () => {
  const { press, row } = await training();
  const realNow = Date.now;
  try {
    const workout = await store.startWorkout();
    Date.now = () => realNow() + 600000;
    await store.addToWorkout(workout.id, press.id);
    const started = store.workout(workout.id).started_at;
    assert.ok(started - workout.started_at >= 600000);
    Date.now = () => realNow() + 1200000;
    await store.addToWorkout(workout.id, row.id);
    assert.equal(store.workout(workout.id).started_at, started);
  } finally {
    Date.now = realNow;
  }
});

test("closing a forgotten workout deletes nothing, so ticks that arrive later from another device still count", async () => {
  const { press, program } = await training();
  const workout = await store.startWorkout(program.id);
  const item = store.workoutItems(workout.id).find((entry) => entry.exercise_id === press.id);
  const [first, second, third] = store.workoutSets(item.id);
  await store.toggleWorkoutSet(first.id);
  await client.requestSync();
  await settled();
  const realNow = Date.now;
  Date.now = () => realNow() + 13 * 3600000;
  try {
    await client.requestSync();
    await until(() => store.workout(workout.id).finished_at);
    await settled();
  } finally {
    Date.now = realNow;
  }
  assert.equal(store.workout(workout.id).finished_at, store.workoutSets(item.id).find((set) => set.id === first.id).done_at);
  assert.equal(store.workoutSets(item.id).length, 3);
  const tick = Date.now();
  await otherDevice(worker, env, { mutations: [mutation("workout_sets", { ...second, done_at: tick }), mutation("workout_sets", { ...third, done_at: tick })] });
  await client.requestSync();
  await settled();
  await until(() => store.workoutSets(item.id).filter((set) => set.done_at).length === 3);
  assert.equal(rows(env, `SELECT COUNT(*) AS n FROM workout_sets WHERE workout_exercise_id = '${item.id}' AND done_at IS NOT NULL`)[0].n, 3);
  assert.deepEqual(store.workoutHistory().map((session) => session.workout.id), [workout.id]);
});

test("deleting an exercise or a group removes the finished workouts it empties and counts what History loses", async () => {
  const { press, row } = await training();
  const finish = async (exerciseIds) => {
    const workout = await store.startWorkout();
    for (const id of exerciseIds) await store.addToWorkout(workout.id, id);
    await store.addToWorkout(workout.id, exerciseIds[0]);
    assert.equal(store.workoutItems(workout.id).length, exerciseIds.length);
    for (const item of store.workoutItems(workout.id)) await store.toggleWorkoutSet(store.workoutSets(item.id)[0].id);
    await store.finishWorkout(workout.id);
    return workout;
  };
  const both = await finish([press.id, row.id]);
  const pressOnly = await finish([press.id]);
  assert.equal(store.setsOf(press.id).length, 1);
  assert.deepEqual(store.historyCount([press.id]), { workouts: 2, sets: 2 });
  assert.deepEqual(store.historyCount([press.id, row.id]), { workouts: 2, sets: 3 });
  await store.deleteExercise(press.id);
  assert.equal(store.workout(pressOnly.id), null);
  assert.notEqual(store.workout(both.id), null);
  assert.deepEqual(store.workoutHistory().map((session) => session.workout.id), [both.id]);
  await store.deleteGroup("Back");
  assert.equal(store.workout(both.id), null);
  assert.deepEqual(store.workoutHistory(), []);
  await client.requestSync();
  await settled();
  assert.equal(count("workouts"), 0);
  assert.equal(count("workout_exercises"), 0);
});

test("progress follows the heaviest set and breaks a tie on weight with more reps", async () => {
  const { press, program } = await training();
  const later = await store.startWorkout(program.id);
  const pressItem = store.workoutItems(later.id).find((item) => item.exercise_id === press.id);
  const [light, heavy, heavier] = store.workoutSets(pressItem.id);
  await store.updateWorkoutSet(light.id, { weight_kg: 80, reps: 8 });
  await store.updateWorkoutSet(heavy.id, { weight_kg: 85, reps: 5 });
  await store.updateWorkoutSet(heavier.id, { weight_kg: 85, reps: 6 });
  for (const set of [light, heavy, heavier]) await store.toggleWorkoutSet(set.id);
  await store.finishWorkout(later.id);
  const pressSessions = store.exerciseProgress().find((entry) => entry.exercise.id === press.id).sessions;
  const top = pressSessions[pressSessions.length - 1];
  assert.deepEqual([top.value, top.best.weight_kg, top.best.reps], [85, 85, 6]);
});

test("progress follows the kind of the latest set, so kilograms and reps never share a line", async () => {
  const { press } = await training();
  const log = async (weight, reps) => {
    const workout = await store.startWorkout();
    await store.addToWorkout(workout.id, press.id);
    const set = store.workoutSets(store.workoutItems(workout.id)[0].id)[0];
    await store.updateWorkoutSet(set.id, { weight_kg: weight, reps });
    await store.toggleWorkoutSet(set.id);
    await store.finishWorkout(workout.id);
  };
  await log(60, 10);
  await log(null, 15);
  await log(62.5, 8);
  const weighted = store.exerciseProgress().find((entry) => entry.exercise.id === press.id).sessions;
  assert.deepEqual(weighted.map((session) => session.value), [60, 62.5]);
  await log(0, 18);
  const bodyweight = store.exerciseProgress().find((entry) => entry.exercise.id === press.id).sessions;
  assert.deepEqual(bodyweight.map((session) => session.value), [15, 18]);
});

test("a backup carries programs and finished workouts to a fresh device", async () => {
  const { program } = await training();
  const workout = await store.startWorkout(program.id);
  await store.toggleWorkoutSet(store.workoutSets(store.workoutItems(workout.id)[0].id)[0].id);
  await store.finishWorkout(workout.id);
  const file = JSON.parse(JSON.stringify(await store.exportData()));
  await reset();
  await store.initStore();
  const plan = store.planImport(file);
  assert.deepEqual(plan.counts, { exercises: 2, sets: 2, programs: 1, workouts: 1 });
  await store.applyImport(plan);
  assert.equal(store.programItems(store.programs()[0].id).length, 2);
  assert.deepEqual(store.recentBreakdown().current.byGroup, { Chest: 1 });
});

test("ticking a set and editing set numbers save without a render, adding a set renders", async () => {
  const { press, program } = await training();
  const workout = await store.startWorkout(program.id);
  const item = store.workoutItems(workout.id)[0];
  const [first] = store.workoutSets(item.id);
  let renders = 0;
  const changed = () => (renders += 1);
  store.storeEvents.addEventListener("changed", changed);
  assert.equal(await store.toggleWorkoutSet(first.id), true);
  await store.updateWorkoutSet(first.id, { reps: 12 });
  await store.updateSet(store.setsOf(press.id)[0].id, { reps: 8 });
  assert.equal(renders, 0);
  await store.addWorkoutSet(item.id);
  assert.equal(renders, 1);
  store.storeEvents.removeEventListener("changed", changed);
  const saved = (await local("workout_sets")).find((set) => set.id === first.id);
  assert.equal(saved.reps, 12);
  assert.ok(saved.done_at);
  assert.equal((await local("exercise_sets")).find((set) => set.id === store.setsOf(press.id)[0].id).reps, 8);
  assert.ok((await db.countOutbox()) > 0);
});

test("a local set edit in flight survives a concurrent store hydration", async () => {
  const { press, program } = await training();
  const workout = await store.startWorkout(program.id);
  const item = store.workoutItems(workout.id)[0];
  const [first] = store.workoutSets(item.id);
  const saving = store.updateWorkoutSet(first.id, { weight_kg: 95, reps: 5 });
  syncEventsProbe();
  await saving;
  await sleep(20);
  assert.equal(store.workoutSets(item.id)[0].weight_kg, 95);
  assert.equal(store.workoutSets(item.id)[0].reps, 5);
});

function syncEventsProbe() {
  client.syncEvents.dispatchEvent(new CustomEvent("changed"));
}

test("closing an older forgotten workout does not overwrite an exercise card updated by a newer workout, and backup restores unpruned deletions and group order", async () => {
  const { press } = await training();
  const emptyGroup = await store.addGroup("Calves");
  const snapshot = JSON.parse(JSON.stringify(await store.exportData()));
  const realNow = Date.now;
  let oldWorkout;
  try {
    Date.now = () => realNow() - 20 * 3600000;
    oldWorkout = await store.startWorkout();
    await store.addToWorkout(oldWorkout.id, press.id);
    const oldSet = store.workoutSets(store.workoutItems(oldWorkout.id)[0].id)[0];
    await store.updateWorkoutSet(oldSet.id, { weight_kg: 40, reps: 12 });
    await store.toggleWorkoutSet(oldSet.id);

    Date.now = () => realNow() - 2 * 3600000;
    const recent = await store.startWorkout();
    await store.addToWorkout(recent.id, press.id);
    const recentItem = store.workoutItems(recent.id)[0];
    for (const s of store.workoutSets(recentItem.id).slice(1)) await store.deleteWorkoutSet(s.id);
    const recentSet = store.workoutSets(recentItem.id)[0];
    await store.updateWorkoutSet(recentSet.id, { weight_kg: 80, reps: 6 });
    await store.toggleWorkoutSet(recentSet.id);
    await store.finishWorkout(recent.id);
  } finally {
    Date.now = realNow;
  }
  await client.requestSync();
  await until(() => store.workout(oldWorkout.id).finished_at);
  await settled();
  assert.deepEqual(store.setsOf(press.id).map((s) => [s.weight_kg, s.reps]), [[80, 6]]);

  await store.deleteExercise(press.id);
  await store.deleteGroup(emptyGroup);
  const plan = store.planImport(snapshot);
  assert.equal(plan.counts.exercises, 1);
  assert.ok(plan.groups.order.includes(emptyGroup));
  await store.applyImport(plan);
  assert.ok(store.exercise(press.id));
  assert.ok(store.groupOrder().includes(emptyGroup));
});

test("a multi-page pull recovers a missing row in another table whose cursor was ahead", async () => {
  await reset();
  const exercise = exerciseRow();
  const sets = Array.from({ length: 420 }, (_, index) => setRow(exercise.id, { position: index }));
  const program = { id: "prog-missing", title: "Legs", position: 0, created_at: 1700000000000, deleted_at: null };
  await otherDevice(worker, env, { mutations: [mutation("programs", program), mutation("exercises", exercise), ...sets.slice(0, 198).map((row) => mutation("exercise_sets", row))] });
  await otherDevice(worker, env, { mutations: sets.slice(198, 398).map((row) => mutation("exercise_sets", row)) });
  await otherDevice(worker, env, { mutations: sets.slice(398).map((row) => mutation("exercise_sets", row)) });
  await db.setMeta("cursors", { programs: { rev: 99, id: "zzz" } });
  await client.requestSync();
  await settled();
  assert.equal((await local("exercise_sets")).length, 420);
  assert.equal((await local("programs")).length, 1);
});
