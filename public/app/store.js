import { TABLES, readAll, writeRows, prune } from "./db.js";
import { scheduleSync, syncEvents } from "./sync.js";
import { t, muscleGroupName } from "./i18n.js";

export const MUSCLE_GROUPS = ["Back", "LowerBack", "Chest", "Quads", "Hamstrings", "Calves", "Shoulders", "Traps", "Biceps", "Triceps", "Forearms", "Abs", "Adductors", "Abductors", "Glutes", "Neck", "Cardio"];

export const storeEvents = new EventTarget();

const TICK_WINDOW_MS = 12 * 3600000;
const DEFAULT_REST = 120;
const GROUPS = "groups";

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

function savedGroups() {
  const row = cache.prefs.get(GROUPS);
  if (!row || row.deleted_at) return null;
  try {
    const value = JSON.parse(row.value);
    const names = value && typeof value.names === "object" && value.names ? value.names : {};
    if (!Array.isArray(value.order)) return null;
    const order = [...new Set(value.order)].filter((id) => MUSCLE_GROUPS.includes(id) || typeof names[id] === "string");
    return { order, names: Object.fromEntries(order.filter((id) => names[id]).map((id) => [id, names[id]])) };
  } catch {
    return null;
  }
}

const groups = () => savedGroups() || { order: [...MUSCLE_GROUPS], names: {} };

export const groupOrder = () => groups().order;

export function groupName(id) {
  const custom = groups().names[id];
  if (custom) return custom;
  return MUSCLE_GROUPS.includes(id) ? muscleGroupName(id) : t("otherGroup");
}

async function saveGroups(order, names, extra = []) {
  const current = cache.prefs.get(GROUPS);
  const plain = order.length === MUSCLE_GROUPS.length && order.every((id, position) => id === MUSCLE_GROUPS[position]);
  const entry = plain
    ? current && !current.deleted_at
      ? [{ table: "prefs", row: { ...current, deleted_at: now() } }]
      : []
    : [{ table: "prefs", row: { id: GROUPS, value: JSON.stringify({ order, names: Object.fromEntries(order.filter((id) => names[id]).map((id) => [id, names[id]])) }), deleted_at: null } }];
  await commit([...extra, ...entry]);
}

export const setGroupOrder = (order) => saveGroups(order, groups().names);

export function defaultGroups() {
  const builtIn = groupOrder().filter((id) => MUSCLE_GROUPS.includes(id));
  return builtIn.length === MUSCLE_GROUPS.length && builtIn.every((id, position) => id === MUSCLE_GROUPS[position]);
}

export function resetGroups() {
  const { order, names } = groups();
  return saveGroups([...MUSCLE_GROUPS, ...order.filter((id) => !MUSCLE_GROUPS.includes(id))], names);
}

const sameName = (a, b) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

export async function addGroup(name) {
  const { order, names } = groups();
  const existing = order.find((id) => sameName(groupName(id), name));
  if (existing) return existing;
  const builtIn = MUSCLE_GROUPS.find((id) => !order.includes(id) && sameName(muscleGroupName(id), name));
  const id = builtIn || uid();
  await saveGroups([...order, id], builtIn ? names : { ...names, [id]: name.trim() });
  return id;
}

export const groupSize = (id) => exercisesIn(id).length;

export async function deleteGroup(id) {
  const { order, names } = groups();
  const stamp = now();
  const extra = exercisesIn(id).flatMap((row) => [
    { table: "exercises", row: { ...row, deleted_at: stamp } },
    ...setsOf(row.id).map((set) => ({ table: "exercise_sets", row: { ...set, deleted_at: stamp } }))
  ]);
  await saveGroups(order.filter((group) => group !== id), names, extra);
}

export function groupsInUse() {
  const used = new Set(live().map((row) => row.muscle_group));
  const order = groupOrder();
  return [...order.filter((id) => used.has(id)), ...[...used].filter((id) => !order.includes(id))];
}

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
  exercises: (row) => typeof row.name === "string" && row.name.trim() !== "" && typeof row.muscle_group === "string" && row.muscle_group !== "" && Number.isFinite(row.position),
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
  const { order, names } = groups();
  const backupNames = data.groups && data.groups.names && typeof data.groups.names === "object" ? data.groups.names : {};
  const added = [...new Set([...adding.exercises.values()].map((row) => row.muscle_group))].filter(
    (id) => !order.includes(id) && (MUSCLE_GROUPS.includes(id) || (typeof backupNames[id] === "string" && backupNames[id].trim()))
  );
  return {
    entries: Object.keys(BACKUP_COLUMNS).flatMap((table) => [...adding[table].values()].map((row) => ({ table, row }))),
    groups: added.length ? { order: [...order, ...added], names: { ...names, ...Object.fromEntries(added.filter((id) => !MUSCLE_GROUPS.includes(id)).map((id) => [id, backupNames[id].trim()])) } } : null,
    counts: { exercises: adding.exercises.size, sets: adding.exercise_sets.size }
  };
}

export async function applyImport(plan) {
  if (plan.groups) await saveGroups(plan.groups.order, plan.groups.names, plan.entries);
  else await commit(plan.entries);
}

export async function exportData() {
  const data = {};
  for (const [table, columns] of Object.entries(BACKUP_COLUMNS)) {
    const live = (await readAll(table)).filter((row) => !row.deleted_at);
    data[table] = live.map((row) => Object.fromEntries(columns.map((column) => [column, row[column] ?? null])));
  }
  data.groups = groups();
  return { exportedAt: new Date().toISOString(), data };
}
