import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { review } from "../src/analysis.js";
import { environment, context, api, rows } from "./helpers.mjs";

const set = (weight_kg, reps) => ({ weight_kg, reps });

test("a first session has no comparison and steps the weight up once the best set reaches its reps", () => {
  const facts = review([set(70, 12), set(65, 10)], []);
  assert.equal(facts.today, "70×12, 65×10");
  assert.equal(facts.last, null);
  assert.equal(facts.kgChange, null);
  assert.equal(facts.volumeChange, null);
  assert.equal(facts.record, false);
  assert.equal(facts.next, "75 κιλά");
});

test("more weight on the best set is a record and the next step uses the smallest jump seen", () => {
  const facts = review([set(32.5, 12), set(32.5, 12)], [[set(30, 12), set(30, 12)], [set(25, 12), set(25, 12)]]);
  assert.equal(facts.best, "32,5×12");
  assert.equal(facts.lastBest, "30×12");
  assert.equal(facts.kgChange, "+2,5");
  assert.equal(facts.repsChange, null);
  assert.equal(facts.volumeChange, "+8%");
  assert.equal(facts.record, true);
  assert.equal(facts.next, "35 κιλά");
});

test("missing reps keep the weight and name the reps to reach, and three equal best sets are a stall", () => {
  const facts = review([set(55, 10), set(55, 8)], [[set(55, 10), set(55, 9)], [set(55, 10), set(50, 12)]]);
  assert.equal(facts.kgChange, "0");
  assert.equal(facts.repsChange, "0");
  assert.equal(facts.stalled, true);
  assert.equal(facts.record, false);
  assert.equal(facts.next, "55 κιλά × 12");
});

test("bodyweight sets compare reps, and sets without reps set no target", () => {
  const bodyweight = review([set(null, 16), set(null, 15)], [[set(null, 15), set(null, 15)]]);
  assert.equal(bodyweight.today, "16, 15");
  assert.equal(bodyweight.repsChange, "+1");
  assert.equal(bodyweight.record, true);
  assert.equal(bodyweight.next, "16 επαναλήψεις");
  const corridor = review([set(20, 0), set(20, 0)], [[set(16, 0)]]);
  assert.equal(corridor.kgChange, "+4");
  assert.equal(corridor.next, null);
});

function seed(env) {
  const db = env.DB.sqlite;
  db.prepare("INSERT INTO prefs (id, value, rev) VALUES ('groups', ?, 1)").run(JSON.stringify({ order: ["g1"], names: { g1: "Στήθος" } }));
  db.prepare("INSERT INTO exercises (id, name, muscle_group, position, created_at, rev) VALUES ('e1', 'Πιέσεις', 'g1', 0, 1, 1)").run();
  const workout = db.prepare("INSERT INTO workouts (id, started_at, finished_at, created_at, rev) VALUES (?, ?, ?, ?, 1)");
  const item = db.prepare("INSERT INTO workout_exercises (id, workout_id, exercise_id, position, created_at, rev) VALUES (?, ?, 'e1', 0, 1, 1)");
  const done = db.prepare("INSERT INTO workout_sets (id, workout_exercise_id, position, weight_kg, reps, done_at, created_at, rev) VALUES (?, ?, ?, ?, ?, 1, 1, 1)");
  workout.run("w1", 1000, 2000, 1000);
  item.run("i1", "w1");
  done.run("s1", "i1", 0, 30, 12);
  workout.run("w2", 5000, 6000, 5000);
  item.run("i2", "w2");
  done.run("s2", "i2", 0, 35, 12);
  workout.run("w3", 9000, null, 9000);
}

function model(replies) {
  const calls = [];
  return {
    calls,
    run: async (name, input) => {
      calls.push({ name, input });
      return { choices: [{ message: { role: "assistant", content: replies.shift() } }] };
    }
  };
}

const good = JSON.stringify({ summary: "Νέο ρεκόρ στις πιέσεις.", notes: ["+5 κιλά στο καλύτερο σετ. Επόμενη φορά: 40 κιλά."] });

test("the analysis of a finished workout is written once from its facts and kept until they change", async () => {
  const AI = model([good, good]);
  const env = environment({ AI });
  seed(env);
  const first = await api(worker, env, "/api/analysis", { body: { id: "w2" } });
  assert.equal(first.status, 200);
  assert.deepEqual(first.json, { summary: "Νέο ρεκόρ στις πιέσεις.", notes: [{ item: "i2", text: "+5 κιλά στο καλύτερο σετ. Επόμενη φορά: 40 κιλά." }] });
  const facts = JSON.parse(AI.calls[0].input.messages[0].content.split("\n\n")[1]);
  assert.deepEqual(facts, [{ name: "Πιέσεις (Στήθος)", today: "35×12", last: "30×12", best: "35×12", lastBest: "30×12", kgChange: "+5", repsChange: null, volumeChange: "+17%", record: true, stalled: false, next: "40 κιλά" }]);
  assert.equal((await api(worker, env, "/api/analysis", { body: { id: "w2" } })).status, 200);
  assert.equal(AI.calls.length, 1);
  env.DB.sqlite.prepare("UPDATE workout_sets SET reps = 10 WHERE id = 's2'").run();
  assert.equal((await api(worker, env, "/api/analysis", { body: { id: "w2" } })).status, 200);
  assert.equal(AI.calls.length, 2);
  assert.equal(rows(env, "SELECT COUNT(*) AS n FROM analyses")[0].n, 1);
});

test("an unknown or unfinished workout has no analysis and an unusable reply is not kept", async () => {
  const env = environment({ AI: model(["not json", JSON.stringify({ summary: "x", notes: [] })]) });
  seed(env);
  assert.equal((await api(worker, env, "/api/analysis", { body: { id: "nope" } })).status, 404);
  assert.equal((await api(worker, env, "/api/analysis", { body: { id: "w3" } })).status, 404);
  assert.equal((await api(worker, env, "/api/analysis", { body: { id: "w1" } })).status, 503);
  assert.equal((await api(worker, env, "/api/analysis", { body: { id: "w1" } })).status, 503);
  assert.equal(rows(env, "SELECT COUNT(*) AS n FROM analyses")[0].n, 0);
});

test("the nightly sweep drops the analysis of a deleted workout", async () => {
  const env = environment({ AI: model([good]) });
  seed(env);
  await api(worker, env, "/api/analysis", { body: { id: "w2" } });
  env.DB.sqlite.prepare("DELETE FROM workouts WHERE id = 'w2'").run();
  const ctx = context();
  await worker.scheduled({ scheduledTime: Date.now() }, env, ctx);
  await ctx.settle();
  assert.equal(rows(env, "SELECT COUNT(*) AS n FROM analyses")[0].n, 0);
});
