import { TABLES, readAll, writeRows, prune } from "./db.js";
import { scheduleSync, syncEvents } from "./sync.js";

export const MUSCLE_GROUPS = ["Back", "LowerBack", "Chest", "Quads", "Hamstrings", "Calves", "Shoulders", "Traps", "Biceps", "Triceps", "Forearms", "Abs", "Adductors", "Abductors", "Glutes", "Neck", "Cardio"];

export const storeEvents = new EventTarget();

const TICK_WINDOW_MS = 12 * 3600000;
const DEFAULT_REST = 120;
const GROUP_ORDER = "groupOrder";

const cache = { exercises: new Map(), exercise_sets: new Map(), prefs: new Map() };
let setsByExercise = null;

const uid = () => crypto.randomUUID();
const now = () => Date.now();
const byPosition = (a, b) => a.position - b.position || a.created_at - b.created_at;

function index() {
  if (setsByExercise) return setsByExercise;
  setsByExercise = new Map();
  for (const row of cache.exercise_sets.values()) {
    if (row.deleted_at) continue;
    const rows = setsByExercise.get(row.exercise_id);
    if (rows) rows.push(row);
    else setsByExercise.set(row.exercise_id, [row]);
  }
  for (const rows of setsByExercise.values()) rows.sort(byPosition);
  return setsByExercise;
}

async function commit(entries) {
  if (entries.length === 0) return;
  for (const entry of entries) cache[entry.table].set(entry.row.id, entry.row);
  setsByExercise = null;
  await writeRows(entries);
  storeEvents.dispatchEvent(new CustomEvent("changed"));
  scheduleSync();
}

async function hydrate() {
  for (const table of TABLES) cache[table] = new Map((await readAll(table)).map((row) => [row.id, row]));
  setsByExercise = null;
}

export async function initStore() {
  await hydrate();
  prune().catch(() => {});
  syncEvents.addEventListener("changed", async () => {
    await hydrate();
    storeEvents.dispatchEvent(new CustomEvent("changed"));
  });
}

export function exercise(id) {
  const row = cache.exercises.get(id);
  return row && !row.deleted_at ? row : null;
}

const live = () => [...cache.exercises.values()].filter((row) => !row.deleted_at);

export const exercisesIn = (group) => live().filter((row) => row.muscle_group === group).sort(byPosition);

function savedGroupOrder() {
  const row = cache.prefs.get(GROUP_ORDER);
  if (!row || row.deleted_at) return null;
  try {
    const order = JSON.parse(row.value);
    return Array.isArray(order) ? order.filter((group) => MUSCLE_GROUPS.includes(group)) : null;
  } catch {
    return null;
  }
}

export function groupOrder() {
  const saved = savedGroupOrder() || [];
  return [...new Set(saved), ...MUSCLE_GROUPS.filter((group) => !saved.includes(group))];
}

export const customGroupOrder = () => savedGroupOrder() !== null;

export async function setGroupOrder(order) {
  const current = cache.prefs.get(GROUP_ORDER);
  if (order.every((group, position) => group === MUSCLE_GROUPS[position])) {
    if (current && !current.deleted_at) await commit([{ table: "prefs", row: { ...current, deleted_at: now() } }]);
    return;
  }
  await commit([{ table: "prefs", row: { id: GROUP_ORDER, value: JSON.stringify(order), deleted_at: null } }]);
}

export const groupsInUse = () => groupOrder().filter((group) => live().some((row) => row.muscle_group === group));

export const setsOf = (exerciseId) => (index().get(exerciseId) || []).slice();

export const isDone = (set) => Boolean(set.done_at) && now() - set.done_at < TICK_WINDOW_MS;

export function lastDone(exerciseId) {
  let latest = 0;
  for (const set of setsOf(exerciseId)) if (set.done_at > latest) latest = set.done_at;
  return latest || null;
}

export async function createExercise(name, muscleGroup) {
  const stamp = now();
  const siblings = exercisesIn(muscleGroup);
  const row = {
    id: uid(),
    name,
    muscle_group: muscleGroup,
    settings: null,
    notes: null,
    rest_seconds: DEFAULT_REST,
    position: siblings.length ? siblings[siblings.length - 1].position + 1 : 0,
    created_at: stamp,
    deleted_at: null
  };
  const set = { id: uid(), exercise_id: row.id, position: 0, weight_kg: null, reps: null, done_at: null, created_at: stamp, deleted_at: null };
  await commit([{ table: "exercises", row }, { table: "exercise_sets", row: set }]);
  return row;
}

export async function updateExercise(id, patch) {
  const current = exercise(id);
  if (!current) return;
  const next = { ...current, ...patch };
  if (patch.muscle_group && patch.muscle_group !== current.muscle_group) {
    const siblings = exercisesIn(patch.muscle_group);
    next.position = siblings.length ? siblings[siblings.length - 1].position + 1 : 0;
  }
  await commit([{ table: "exercises", row: next }]);
}

export async function deleteExercise(id) {
  const current = exercise(id);
  if (!current) return;
  const stamp = now();
  await commit([
    { table: "exercises", row: { ...current, deleted_at: stamp } },
    ...setsOf(id).map((set) => ({ table: "exercise_sets", row: { ...set, deleted_at: stamp } }))
  ]);
}

export async function moveExercise(id, direction) {
  const current = exercise(id);
  if (!current) return;
  const order = exercisesIn(current.muscle_group);
  const from = order.findIndex((row) => row.id === id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= order.length) return;
  const [moved] = order.splice(from, 1);
  order.splice(to, 0, moved);
  await commit(order.flatMap((row, position) => (row.position === position ? [] : [{ table: "exercises", row: { ...row, position } }])));
}

export async function addSet(exerciseId) {
  const sets = setsOf(exerciseId);
  const last = sets[sets.length - 1];
  await commit([
    {
      table: "exercise_sets",
      row: {
        id: uid(),
        exercise_id: exerciseId,
        position: last ? last.position + 1 : 0,
        weight_kg: last?.weight_kg ?? null,
        reps: last?.reps ?? null,
        done_at: null,
        created_at: now(),
        deleted_at: null
      }
    }
  ]);
}

export async function updateSet(id, patch) {
  const current = cache.exercise_sets.get(id);
  if (!current || current.deleted_at) return;
  await commit([{ table: "exercise_sets", row: { ...current, ...patch } }]);
}

export async function deleteSet(id) {
  const current = cache.exercise_sets.get(id);
  if (!current || current.deleted_at) return;
  await commit([{ table: "exercise_sets", row: { ...current, deleted_at: now() } }]);
}

export async function toggleSet(id) {
  const current = cache.exercise_sets.get(id);
  if (!current || current.deleted_at) return false;
  const completing = !isDone(current);
  await commit([{ table: "exercise_sets", row: { ...current, done_at: completing ? now() : null } }]);
  return completing;
}

const BACKUP_COLUMNS = {
  exercises: ["id", "name", "muscle_group", "settings", "notes", "rest_seconds", "position", "created_at"],
  exercise_sets: ["id", "exercise_id", "position", "weight_kg", "reps", "done_at", "created_at"]
};

const BACKUP_VALID = {
  exercises: (row) => typeof row.name === "string" && row.name.trim() !== "" && MUSCLE_GROUPS.includes(row.muscle_group) && Number.isFinite(row.position),
  exercise_sets: (row, adding) => Number.isFinite(row.position) && (adding.exercises.has(row.exercise_id) || Boolean(exercise(row.exercise_id)))
};

export function planImport(payload) {
  const data = payload && payload.data;
  if (!data || typeof data !== "object" || !Object.keys(BACKUP_COLUMNS).some((table) => Array.isArray(data[table]))) return null;
  const adding = { exercises: new Map(), exercise_sets: new Map() };
  for (const [table, columns] of Object.entries(BACKUP_COLUMNS)) {
    for (const raw of Array.isArray(data[table]) ? data[table] : []) {
      if (!raw || typeof raw.id !== "string" || !raw.id || raw.deleted_at || cache[table].has(raw.id) || !Number.isFinite(raw.created_at)) continue;
      const row = Object.fromEntries(columns.map((column) => [column, raw[column] ?? null]));
      row.deleted_at = null;
      if (BACKUP_VALID[table](row, adding)) adding[table].set(row.id, row);
    }
  }
  return {
    entries: Object.keys(BACKUP_COLUMNS).flatMap((table) => [...adding[table].values()].map((row) => ({ table, row }))),
    counts: { exercises: adding.exercises.size, sets: adding.exercise_sets.size }
  };
}

export async function applyImport(plan) {
  await commit(plan.entries);
}

export async function exportData() {
  const data = {};
  for (const [table, columns] of Object.entries(BACKUP_COLUMNS)) {
    const live = (await readAll(table)).filter((row) => !row.deleted_at);
    data[table] = live.map((row) => Object.fromEntries(columns.map((column) => [column, row[column] ?? null])));
  }
  return { exportedAt: new Date().toISOString(), data };
}
