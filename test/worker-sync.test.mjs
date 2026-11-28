import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { environment, context, sync, exerciseRow, setRow, programRow, workoutRow, linkRow, loggedSet, mutation, rows } from "./helpers.mjs";

const ids = (list) => list.map((row) => row.id).sort();

test("stores a push under one new rev and hands it back with cursors", async () => {
  const env = environment();
  const exercise = exerciseRow();
  const sets = [setRow(exercise.id), setRow(exercise.id, { position: 1 })];
  const first = await sync(worker, env, { mutations: [mutation("exercises", exercise), ...sets.map((set) => mutation("exercise_sets", set))] });
  assert.equal(first.status, 200);
  assert.deepEqual(first.json.changes.exercises.map((row) => [row.id, row.name, row.rev]), [[exercise.id, "Chest press", 1]]);
  assert.deepEqual(ids(first.json.changes.exercise_sets), ids(sets));
  assert.ok(first.json.changes.exercise_sets.every((row) => row.rev === 1 && row.deleted_at === undefined));
  assert.deepEqual(first.json.cursors, { exercises: { rev: 1, id: exercise.id }, exercise_sets: { rev: 1, id: ids(sets)[1] }, prefs: { rev: 0, id: "" }, programs: { rev: 0, id: "" }, program_exercises: { rev: 0, id: "" }, workouts: { rev: 0, id: "" }, workout_exercises: { rev: 0, id: "" }, workout_sets: { rev: 0, id: "" } });
  assert.equal(first.json.hasMore, false);
  assert.equal(first.json.deletions, 1);
  assert.deepEqual(first.json.live, { exercises: [exercise.id], exercise_sets: ids(sets), prefs: [], programs: [], program_exercises: [], workouts: [], workout_exercises: [], workout_sets: [] });

  const second = await sync(worker, env, { cursors: first.json.cursors, deletions: first.json.deletions, mutations: [] });
  assert.deepEqual(second.json.changes, { exercises: [], exercise_sets: [], prefs: [], programs: [], program_exercises: [], workouts: [], workout_exercises: [], workout_sets: [] });
  assert.deepEqual(second.json.cursors, first.json.cursors);
  assert.equal(second.json.live, null);
});

test("updates a row in place, bumps its rev and sends it to clients behind the cursor", async () => {
  const env = environment();
  const exercise = exerciseRow();
  const first = await sync(worker, env, { mutations: [mutation("exercises", exercise)] });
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
  await sync(worker, env, {
    mutations: [mutation("exercises", keep), mutation("exercises", gone), mutation("exercise_sets", setRow(keep.id)), ...goneSets.map((set) => mutation("exercise_sets", set))]
  });
  const removal = await sync(worker, env, {
    deletions: 1,
    mutations: [mutation("exercises", { id: gone.id, deleted_at: 1700000001000 }), ...goneSets.map((set) => mutation("exercise_sets", { id: set.id, deleted_at: 1700000001000 }))]
  });
  assert.equal(removal.json.deletions, 2);
  assert.deepEqual(rows(env, "SELECT id FROM exercises"), [{ id: keep.id }]);
  assert.deepEqual(rows(env, "SELECT DISTINCT exercise_id FROM exercise_sets"), [{ exercise_id: keep.id }]);
  assert.deepEqual(removal.json.live.exercises, [keep.id]);
  assert.equal(removal.json.live.exercise_sets.length, 1);
  const current = await sync(worker, env, { deletions: 2, mutations: [] });
  assert.equal(current.json.live, null);
});

test("rejects rows missing required columns, keeps the valid ones and logs the rejection", async (t) => {
  const logged = t.mock.method(console, "error", () => {});
  const env = environment();
  const good = exerciseRow();
  const response = await sync(worker, env, { mutations: [mutation("exercises", good), mutation("exercises", exerciseRow({ name: null })), mutation("exercise_sets", { id: "no-parent" }), { table: "nope", row: { id: "x" } }, { table: "exercises", row: {} }] });
  assert.equal(response.status, 200);
  assert.deepEqual(rows(env, "SELECT id FROM exercises"), [{ id: good.id }]);
  const errors = logged.mock.calls.map((call) => JSON.parse(call.arguments[0]).error);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].kind, "sync");
  assert.equal(errors[0].message, "2 rows rejected");
  assert.equal(errors[0].route, "/api/sync");
  assert.match(errors[0].stack, /missing exercises\.name/);
  assert.match(errors[0].stack, /missing exercise_sets\.exercise_id/);
});

test("coerces column types and treats blanks as missing", async () => {
  const env = environment();
  const exercise = exerciseRow({ position: "3", rest_seconds: "", created_at: "1700000000000", notes: 42 });
  await sync(worker, env, { mutations: [mutation("exercises", exercise), mutation("exercise_sets", setRow(exercise.id, { weight_kg: "62.5", reps: "8.9" }))] });
  assert.deepEqual(rows(env, "SELECT position, rest_seconds, created_at, notes FROM exercises"), [{ position: 3, rest_seconds: null, created_at: 1700000000000, notes: "42" }]);
  assert.deepEqual(rows(env, "SELECT weight_kg, reps FROM exercise_sets"), [{ weight_kg: 62.5, reps: 8 }]);
});

test("accepts the largest push a client sends and refuses anything bigger", async () => {
  const env = environment();
  const exercise = exerciseRow();
  const full = [mutation("exercises", exercise), ...Array.from({ length: 199 }, (_, index) => mutation("exercise_sets", setRow(exercise.id, { position: index })))];
  assert.equal((await sync(worker, env, { mutations: full })).status, 200);
  assert.equal(rows(env, "SELECT COUNT(*) AS n FROM exercise_sets")[0].n, 199);
  const over = await sync(worker, env, { mutations: [...full, mutation("exercise_sets", setRow(exercise.id))] });
  assert.equal(over.status, 413);
  assert.equal(over.json.error, "too_many_mutations");
});

test("pulls in pages of 400 ordered by rev then id and resumes exactly where it stopped", async () => {
  const env = environment();
  const exercise = exerciseRow();
  const pushed = [];
  for (const size of [199, 200, 2]) {
    const sets = Array.from({ length: size }, (_, index) => setRow(exercise.id, { position: pushed.length + index }));
    const parent = pushed.length === 0 ? [mutation("exercises", exercise)] : [];
    pushed.push(...sets);
    assert.equal((await sync(worker, env, { mutations: [...parent, ...sets.map((set) => mutation("exercise_sets", set))] })).status, 200);
  }
  const page = await sync(worker, env, { deletions: 1, mutations: [] });
  assert.equal(page.json.changes.exercise_sets.length, 400);
  assert.equal(page.json.hasMore, true);
  const seen = page.json.changes.exercise_sets.map((row) => `${row.rev}|${row.id}`);
  assert.deepEqual(seen, seen.toSorted());
  const rest = await sync(worker, env, { cursors: page.json.cursors, deletions: 1, mutations: [] });
  assert.equal(rest.json.changes.exercise_sets.length, 1);
  assert.equal(rest.json.hasMore, false);
  assert.deepEqual(ids([...page.json.changes.exercise_sets, ...rest.json.changes.exercise_sets]), ids(pushed));
});

test("ignores malformed cursors and starts from the beginning", async () => {
  const env = environment();
  await sync(worker, env, { mutations: [mutation("exercises", exerciseRow())] });
  const pull = await sync(worker, env, { cursors: { exercises: { rev: "abc", id: 7 }, exercise_sets: null }, deletions: 1, mutations: [] });
  assert.equal(pull.json.changes.exercises.length, 1);
  assert.deepEqual(pull.json.cursors.exercise_sets, { rev: 0, id: "" });
});

test("a saved preference syncs to other clients and its removal reaches them as a deletion", async () => {
  const env = environment();
  const order = JSON.stringify(["Chest", "Back"]);
  const saved = await sync(worker, env, { mutations: [mutation("prefs", { id: "groups", value: order })] });
  assert.deepEqual(saved.json.changes.prefs.map((row) => [row.id, row.value]), [["groups", order]]);
  const other = await sync(worker, env, { cursors: { prefs: { rev: 0, id: "" } } });
  assert.deepEqual(other.json.changes.prefs.map((row) => row.value), [order]);
  const reset = await sync(worker, env, { deletions: 1, mutations: [mutation("prefs", { id: "groups", deleted_at: 1700000002000 })] });
  assert.deepEqual(reset.json.live.prefs, []);
});

test("programs and workouts sync with their exercises, sets and finish time", async () => {
  const env = environment();
  const exercise = exerciseRow();
  const program = programRow();
  const workout = workoutRow({ program_id: program.id, title: program.title });
  const item = linkRow("workout_exercises", workout.id, exercise.id);
  const result = await sync(worker, env, {
    mutations: [
      mutation("exercises", exercise),
      mutation("programs", program),
      mutation("program_exercises", linkRow("program_exercises", program.id, exercise.id)),
      mutation("workouts", workout),
      mutation("workout_exercises", item),
      mutation("workout_sets", loggedSet(item.id, { weight_kg: "82.5", reps: "8" }))
    ]
  });
  assert.equal(result.status, 200);
  assert.deepEqual(rows(env, "SELECT title, started_at, finished_at FROM workouts"), [{ title: "Chest day", started_at: 1700000000000, finished_at: 1700000003600 }]);
  assert.deepEqual(rows(env, "SELECT weight_kg, reps, done_at FROM workout_sets"), [{ weight_kg: 82.5, reps: 8, done_at: 1700000001000 }]);
  assert.equal(result.json.changes.program_exercises.length, 1);
  assert.equal(result.json.changes.workout_sets.length, 1);
});

test("the nightly job sweeps everything that hung from a deleted exercise, program or workout", async () => {
  const env = environment();
  const nightly = async () => {
    const ctx = context();
    await worker.scheduled({ scheduledTime: Date.now(), cron: "43 2 * * *" }, env, ctx);
    await ctx.settle();
  };
  const keep = exerciseRow();
  const gone = exerciseRow({ position: 1 });
  const program = programRow();
  const workout = workoutRow();
  const other = workoutRow();
  const kept = linkRow("workout_exercises", workout.id, keep.id);
  const lost = linkRow("workout_exercises", workout.id, gone.id, { position: 1 });
  const elsewhere = linkRow("workout_exercises", other.id, keep.id);
  await sync(worker, env, {
    mutations: [
      mutation("exercises", keep),
      mutation("exercises", gone),
      mutation("programs", program),
      mutation("program_exercises", linkRow("program_exercises", program.id, keep.id)),
      mutation("program_exercises", linkRow("program_exercises", program.id, gone.id, { position: 1 })),
      mutation("workouts", workout),
      mutation("workouts", other),
      mutation("workout_exercises", kept),
      mutation("workout_exercises", lost),
      mutation("workout_exercises", elsewhere),
      mutation("workout_sets", loggedSet(kept.id)),
      mutation("workout_sets", loggedSet(lost.id)),
      mutation("workout_sets", loggedSet(elsewhere.id))
    ]
  });
  await sync(worker, env, { deletions: 1, mutations: [mutation("exercises", { id: gone.id, deleted_at: 1 })] });
  assert.equal(rows(env, "SELECT id FROM program_exercises").length, 2);
  await nightly();
  assert.deepEqual(rows(env, "SELECT exercise_id FROM program_exercises"), [{ exercise_id: keep.id }]);
  assert.deepEqual(rows(env, "SELECT id FROM workout_exercises ORDER BY id"), [{ id: kept.id }, { id: elsewhere.id }].sort((a, b) => (a.id < b.id ? -1 : 1)));
  assert.equal(rows(env, "SELECT id FROM workout_sets").length, 2);
  await sync(worker, env, { deletions: 2, mutations: [mutation("programs", { id: program.id, deleted_at: 2 }), mutation("workouts", { id: other.id, deleted_at: 2 })] });
  await nightly();
  assert.deepEqual(rows(env, "SELECT id FROM program_exercises"), []);
  assert.deepEqual(rows(env, "SELECT id FROM workout_exercises"), [{ id: kept.id }]);
  assert.deepEqual(rows(env, "SELECT workout_exercise_id FROM workout_sets"), [{ workout_exercise_id: kept.id }]);
  const afterSweep = await sync(worker, env, { deletions: 3, mutations: [{ table: "constructor", row: { id: "x" } }, { table: "__proto__", row: { id: "y" } }] });
  assert.equal(afterSweep.status, 200);
  assert.ok(afterSweep.json.live);
});
