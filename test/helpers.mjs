import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";

export const HOST = "gymtracker.example";

export function database() {
  const db = new DatabaseSync(":memory:");
  const dir = new URL("../migrations/", import.meta.url);
  for (const file of readdirSync(dir).sort()) db.exec(readFileSync(new URL(file, dir), "utf8"));
  const statement = (sql, params = []) => ({
    bind: (...values) => statement(sql, values),
    first: async (column) => {
      const row = db.prepare(sql).get(...params);
      if (row === undefined) return null;
      return column ? row[column] : { ...row };
    },
    all: async () => ({ success: true, results: db.prepare(sql).all(...params).map((row) => ({ ...row })) }),
    run: async () => {
      const info = db.prepare(sql).run(...params);
      return { success: true, meta: { changes: info.changes } };
    }
  });
  return {
    sqlite: db,
    prepare: (sql) => statement(sql),
    batch: async (statements) => {
      db.exec("BEGIN");
      try {
        const results = [];
        for (const item of statements) results.push(await item.all());
        db.exec("COMMIT");
        return results;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    }
  };
}

export function context() {
  const pending = [];
  return {
    waitUntil: (promise) => pending.push(promise),
    settle: async () => {
      while (pending.length) await Promise.allSettled(pending.splice(0));
    }
  };
}

export function environment(overrides = {}) {
  return { DB: database(), ACCESS_TEAM_DOMAIN: "team.example", ACCESS_AUD: "aud-1", ...overrides };
}

export function network(routes) {
  const calls = [];
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    calls.push(request.clone());
    for (const [match, respond] of routes) {
      if (typeof match === "string" ? request.url === match : match.test(request.url)) return respond(request);
    }
    throw new Error(`unexpected fetch ${request.url}`);
  };
  return calls;
}

export async function api(worker, env, path, { method = "POST", body, raw, ctx = context(), host = "localhost", headers = {} } = {}) {
  const init = { method, headers: { ...headers } };
  if (raw !== undefined) init.body = raw;
  else if (body !== undefined) init.body = JSON.stringify(body);
  if (init.body !== undefined) init.headers["content-type"] = "application/json";
  const response = await worker.fetch(new Request(`https://${host}${path}`, init), env, ctx);
  await ctx.settle();
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: response.status, headers: response.headers, json, text };
}

export const sync = (worker, env, payload, options = {}) => api(worker, env, "/api/sync", { body: payload, ...options });

let counter = 0;
const uid = (prefix) => `${prefix}-${String(++counter).padStart(4, "0")}`;

export function exerciseRow(overrides = {}) {
  return {
    id: uid("ex"),
    name: "Chest press",
    muscle_group: "Chest",
    settings: null,
    notes: null,
    rest_seconds: 120,
    position: 0,
    created_at: 1700000000000,
    deleted_at: null,
    ...overrides
  };
}

export function setRow(exerciseId, overrides = {}) {
  return {
    id: uid("set"),
    exercise_id: exerciseId,
    position: 0,
    weight_kg: 60,
    reps: 10,
    created_at: 1700000000000,
    deleted_at: null,
    ...overrides
  };
}

export function programRow(overrides = {}) {
  return { id: uid("program"), title: "Chest day", position: 0, created_at: 1700000000000, deleted_at: null, ...overrides };
}

export function workoutRow(overrides = {}) {
  return { id: uid("workout"), program_id: null, title: null, started_at: 1700000000000, finished_at: 1700000003600, created_at: 1700000000000, deleted_at: null, ...overrides };
}

export function linkRow(table, parent, exerciseId, overrides = {}) {
  const key = table === "program_exercises" ? "program_id" : "workout_id";
  return { id: uid("link"), [key]: parent, exercise_id: exerciseId, position: 0, created_at: 1700000000000, deleted_at: null, ...overrides };
}

export function loggedSet(itemId, overrides = {}) {
  return { id: uid("logged"), workout_exercise_id: itemId, position: 0, weight_kg: 60, reps: 10, done_at: 1700000001000, created_at: 1700000000000, deleted_at: null, ...overrides };
}

export const mutation = (table, row) => ({ table, row });

export const rows = (env, sql) => env.DB.sqlite.prepare(sql).all().map((row) => ({ ...row }));
