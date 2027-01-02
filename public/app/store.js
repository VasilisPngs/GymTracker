import { TABLES, readAll, readAllTables, writeRows, prune, onTabMessage } from "./storage.js";
import { scheduleSync, syncEvents } from "./sync.js";
import { t, dayStart, daysBetween } from "./i18n.js";

export const storeEvents = new EventTarget();

const ACTIVE_WINDOW_MS = 12 * 3600000;
const DEFAULT_REST = 120;
const BREAKDOWN_DAYS = 7;
const BREAKDOWN_WEEKS = 4;
const GROUPS = "groups";

const cache = Object.fromEntries(TABLES.map((table) => [table, new Map()]));
let indexes = null;

const uid = () => crypto.randomUUID();
const now = () => Date.now();
const byPosition = (a, b) => a.position - b.position || a.created_at - b.created_at;
const alive = (row) => (row && !row.deleted_at ? row : null);
const rowsOf = (table) => [...cache[table].values()].filter((row) => !row.deleted_at);
const nextPosition = (rows) => (rows.length ? rows[rows.length - 1].position + 1 : 0);
const UNDO_LIMIT = 64;
const undoSnapshots = new Map();

const removal = (table, row, stamp) => ({ table, row: { ...row, deleted_at: stamp } });

function groupBy(table, key) {
  const map = Map.groupBy(rowsOf(table), (row) => row[key]);
  for (const rows of map.values()) rows.sort(byPosition);
  return map;
}

function index() {
  if (!indexes) {
    indexes = {
      sets: groupBy("exercise_sets", "exercise_id"),
      programItems: groupBy("program_exercises", "program_id"),
      workoutItems: groupBy("workout_exercises", "workout_id"),
      workoutSets: groupBy("workout_sets", "workout_exercise_id"),
      exerciseItems: groupBy("workout_exercises", "exercise_id")
    };
  }
  return indexes;
}

const listed = (map, key) => (map.get(key) || []).slice();

let writeSeq = 0;
const pendingWrites = new Map();

async function save(entries) {
  const seq = ++writeSeq;
  const stamp = now();
  const stamped = entries.map((entry) => {
    const existing = cache[entry.table].get(entry.row.id);
    const updated_at = Math.max(stamp, (existing?.updated_at || 0) + 1, entry.row.updated_at || 0, entry.row.deleted_at || 0);
    return { table: entry.table, row: { ...entry.row, updated_at, ...(entry.row.deleted_at ? { deleted_at: updated_at } : {}) } };
  });
  for (const entry of stamped) {
    const key = `${entry.table}:${entry.row.id}`;
    cache[entry.table].set(entry.row.id, entry.row);
    pendingWrites.set(key, { seq, table: entry.table, row: entry.row });
    undoSnapshots.delete(key);
    if (entry.row.deleted_at) {
      undoSnapshots.set(key, entry.row);
      if (undoSnapshots.size > UNDO_LIMIT) undoSnapshots.delete(undoSnapshots.keys().next().value);
    }
  }
  indexes = null;
  try {
    await writeRows(stamped);
  } finally {
    for (const entry of stamped) {
      const key = `${entry.table}:${entry.row.id}`;
      if (pendingWrites.get(key)?.seq === seq) pendingWrites.delete(key);
    }
  }
  scheduleSync();
}

async function commit(entries, quiet = false) {
  if (entries.length === 0) return;
  await save(entries);
  if (!quiet) storeEvents.dispatchEvent(new CustomEvent("changed"));
}

let hydrating = Promise.resolve();
let bound = false;

async function hydrate() {
  const snapshot = await readAllTables();
  for (const table of TABLES) cache[table] = new Map(snapshot[table].map((row) => [row.id, row]));
  for (const { table, row } of pendingWrites.values()) cache[table].set(row.id, row);
  indexes = null;
}

export async function initStore() {
  await hydrate();
  prune().catch(() => {});
  if (bound) return;
  bound = true;
  const reload = () => {
    hydrating = hydrating.catch(() => {}).then(hydrate).then(() => storeEvents.dispatchEvent(new CustomEvent("changed")));
  };
  syncEvents.addEventListener("changed", reload);
  onTabMessage((kind) => {
    if (kind === "write" || kind === "sync") reload();
  });
  syncEvents.addEventListener("synced", () => {
    hydrating.catch(() => {}).then(settleStale).catch(() => {});
  });
}

export const exercise = (id) => alive(cache.exercises.get(id));

const live = () => rowsOf("exercises");

export const exercisesIn = (group) => live().filter((row) => row.muscle_group === group).sort(byPosition);

function savedGroups() {
  const row = cache.prefs.get(GROUPS);
  if (!row || row.deleted_at) return null;
  try {
    const value = JSON.parse(row.value);
    const names = value && typeof value.names === "object" && value.names ? value.names : {};
    if (!Array.isArray(value.order)) return null;
    const order = [...new Set(value.order)].filter((id) => typeof names[id] === "string" && names[id]);
    return { order, names: Object.fromEntries(order.map((id) => [id, names[id]])) };
  } catch {
    return null;
  }
}

const groups = () => savedGroups() || { order: [], names: {} };

export const groupOrder = () => groups().order;

export const groupName = (id) => groups().names[id] || t("otherGroup");

async function saveGroups(order, names, extra = []) {
  await commit([...extra, { table: "prefs", row: { id: GROUPS, value: JSON.stringify({ order, names: Object.fromEntries(order.map((id) => [id, names[id]])) }), deleted_at: null } }]);
}

export const setGroupOrder = (order) => saveGroups(order, groups().names);

const sameName = (a, b) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

export const groupNameTaken = (name, except) => groupOrder().some((id) => id !== except && sameName(groupName(id), name));

export async function addGroup(name) {
  const { order, names } = groups();
  const existing = order.find((id) => sameName(groupName(id), name));
  if (existing) return existing;
  const id = uid();
  await saveGroups([...order, id], { ...names, [id]: name.trim() });
  return id;
}

export async function renameGroup(id, name) {
  if (groupNameTaken(name, id)) return;
  const { order, names } = groups();
  await saveGroups(order, { ...names, [id]: name.trim() });
}

export async function deleteGroup(id) {
  const { order, names } = groups();
  await saveGroups(order.filter((group) => group !== id), names, exercisesRemoval(exercisesIn(id), now()));
}

export function groupsInUse() {
  const used = new Set(live().map((row) => row.muscle_group));
  const order = groupOrder();
  return [...order.filter((id) => used.has(id)), ...[...used].filter((id) => !order.includes(id))];
}

export const setsOf = (exerciseId) => listed(index().sets, exerciseId);

function exerciseRemoval(row, stamp) {
  const items = listed(index().exerciseItems, row.id);
  return [
    removal("exercises", row, stamp),
    ...setsOf(row.id).map((set) => removal("exercise_sets", set, stamp)),
    ...rowsOf("program_exercises").filter((item) => item.exercise_id === row.id).map((item) => removal("program_exercises", item, stamp)),
    ...items.map((item) => removal("workout_exercises", item, stamp)),
    ...items.flatMap((item) => workoutSets(item.id).map((set) => removal("workout_sets", set, stamp)))
  ];
}

function exercisesRemoval(rows, stamp) {
  const entries = rows.flatMap((row) => exerciseRemoval(row, stamp));
  const items = entries.filter((entry) => entry.table === "workout_exercises").map((entry) => entry.row);
  const removed = new Set(items.map((item) => item.id));
  for (const id of new Set(items.map((item) => item.workout_id))) {
    const row = workout(id);
    if (row && row.finished_at && listed(index().workoutItems, id).every((item) => removed.has(item.id))) entries.push(removal("workouts", row, stamp));
  }
  return entries;
}

export function historyCount(exerciseIds) {
  const ids = new Set(exerciseIds);
  const workouts = new Set();
  let sets = 0;
  for (const { workout: row, entries } of finishedSessions()) {
    for (const entry of entries) {
      if (!ids.has(entry.exercise.id)) continue;
      workouts.add(row.id);
      sets += entry.sets.length;
    }
  }
  return { workouts: workouts.size, sets };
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
    position: nextPosition(siblings),
    created_at: stamp,
    deleted_at: null
  };
  const set = { id: uid(), exercise_id: row.id, position: 0, weight_kg: null, reps: null, created_at: stamp, deleted_at: null };
  await commit([{ table: "exercises", row }, { table: "exercise_sets", row: set }]);
  return row;
}

export async function updateExercise(id, patch) {
  const current = exercise(id);
  if (!current) return;
  const next = { ...current, ...patch };
  if (patch.muscle_group && patch.muscle_group !== current.muscle_group) {
    next.position = nextPosition(exercisesIn(patch.muscle_group));
  }
  await commit([{ table: "exercises", row: next }]);
}

export async function deleteExercise(id, quiet = false) {
  const current = exercise(id);
  if (!current) return;
  await commit(exercisesRemoval([current], now()), quiet);
}

export async function moveExercise(id, direction) {
  const current = exercise(id);
  if (!current) return;
  const rows = exercisesIn(current.muscle_group);
  const ids = shift(rows, id, direction);
  if (ids) await reorder("exercises", rows, ids);
}

export const setExerciseOrder = (group, ids) => reorder("exercises", exercisesIn(group), ids);

export async function addSet(exerciseId) {
  const sets = setsOf(exerciseId);
  const last = sets[sets.length - 1];
  await commit([
    {
      table: "exercise_sets",
      row: {
        id: uid(),
        exercise_id: exerciseId,
        position: nextPosition(sets),
        weight_kg: last?.weight_kg ?? null,
        reps: last?.reps ?? null,
        created_at: now(),
        deleted_at: null
      }
    }
  ]);
}

export async function updateSet(id, patch) {
  const current = alive(cache.exercise_sets.get(id));
  if (current) await save([{ table: "exercise_sets", row: { ...current, ...patch } }]);
}

export async function deleteSet(id) {
  const current = alive(cache.exercise_sets.get(id));
  if (current) await commit([removal("exercise_sets", current, now())]);
}

async function reorder(table, rows, ids) {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const ordered = [...ids.filter((id) => byId.has(id)).map((id) => byId.get(id)), ...rows.filter((row) => !ids.includes(row.id))];
  await commit(ordered.flatMap((row, position) => (row.position === position ? [] : [{ table, row: { ...row, position } }])));
}

function shift(rows, id, direction) {
  const ids = rows.map((row) => row.id);
  const from = ids.indexOf(id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= ids.length) return null;
  ids.splice(to, 0, ids.splice(from, 1)[0]);
  return ids;
}

export const programs = () => rowsOf("programs").sort(byPosition);

const program = (id) => alive(cache.programs.get(id));

export const programItems = (programId) => listed(index().programItems, programId).filter((item) => exercise(item.exercise_id));

export async function createProgram(title) {
  const stamp = now();
  const row = { id: uid(), title: title.trim(), position: nextPosition(programs()), created_at: stamp, deleted_at: null };
  await commit([{ table: "programs", row }]);
  return row;
}

export async function renameProgram(id, title) {
  const current = program(id);
  if (current) await commit([{ table: "programs", row: { ...current, title: title.trim() } }]);
}

export async function deleteProgram(id) {
  const current = program(id);
  if (!current) return;
  const stamp = now();
  await commit([removal("programs", current, stamp), ...listed(index().programItems, id).map((item) => removal("program_exercises", item, stamp))]);
}

export async function moveProgram(id, direction) {
  const ids = shift(programs(), id, direction);
  if (ids) await reorder("programs", programs(), ids);
}

export async function addToProgram(programId, exerciseId) {
  if (!program(programId) || !exercise(exerciseId)) return;
  const stamp = now();
  const row = { id: uid(), program_id: programId, exercise_id: exerciseId, position: nextPosition(listed(index().programItems, programId)), created_at: stamp, deleted_at: null };
  await commit([{ table: "program_exercises", row }]);
}

export async function removeFromProgram(itemId) {
  const current = alive(cache.program_exercises.get(itemId));
  if (current) await commit([removal("program_exercises", current, now())]);
}

export const setProgramOrder = (programId, ids) => reorder("program_exercises", listed(index().programItems, programId), ids);

const workout = (id) => alive(cache.workouts.get(id));

export const workoutItems = (workoutId) => listed(index().workoutItems, workoutId).filter((item) => exercise(item.exercise_id));

export const workoutSets = (itemId) => listed(index().workoutSets, itemId);

function lastActivity(row) {
  let latest = row.started_at;
  for (const item of listed(index().workoutItems, row.id)) for (const set of workoutSets(item.id)) if (set.done_at > latest) latest = set.done_at;
  return latest;
}

const isActive = (row) => !row.finished_at && now() - lastActivity(row) < ACTIVE_WINDOW_MS;

export function activeWorkout() {
  return rowsOf("workouts").filter(isActive).sort((a, b) => b.started_at - a.started_at)[0] || null;
}

function itemEntries(workoutId, exerciseId, position, stamp) {
  const item = { id: uid(), workout_id: workoutId, exercise_id: exerciseId, position, created_at: stamp, deleted_at: null };
  const template = setsOf(exerciseId);
  const sets = (template.length ? template : [{ weight_kg: null, reps: null }]).map((set, index) => ({
    id: uid(),
    workout_exercise_id: item.id,
    position: index,
    weight_kg: set.weight_kg ?? null,
    reps: set.reps ?? null,
    done_at: null,
    created_at: stamp,
    deleted_at: null
  }));
  return [{ table: "workout_exercises", row: item }, ...sets.map((row) => ({ table: "workout_sets", row }))];
}

export async function startWorkout(programId = null) {
  const current = activeWorkout();
  if (current) return current;
  const source = programId ? program(programId) : null;
  const stamp = now();
  const row = { id: uid(), program_id: source ? source.id : null, title: source ? source.title : null, started_at: stamp, finished_at: null, created_at: stamp, deleted_at: null };
  const entries = [{ table: "workouts", row }];
  if (source) programItems(source.id).forEach((item, position) => entries.push(...itemEntries(row.id, item.exercise_id, position, stamp)));
  await commit(entries);
  return row;
}

export async function addToWorkout(workoutId, exerciseId) {
  const row = workout(workoutId);
  const items = workoutItems(workoutId);
  if (!row || row.finished_at || !exercise(exerciseId) || items.some((item) => item.exercise_id === exerciseId)) return;
  const stamp = now();
  const entries = itemEntries(workoutId, exerciseId, nextPosition(listed(index().workoutItems, workoutId)), stamp);
  if (items.length === 0) entries.push({ table: "workouts", row: { ...row, started_at: stamp } });
  await commit(entries);
}

function itemRemoval(item, stamp) {
  return [removal("workout_exercises", item, stamp), ...workoutSets(item.id).map((set) => removal("workout_sets", set, stamp))];
}

export async function removeFromWorkout(itemId) {
  const current = alive(cache.workout_exercises.get(itemId));
  if (current) await commit(itemRemoval(current, now()));
}

export async function moveWorkoutItem(itemId, direction) {
  const current = alive(cache.workout_exercises.get(itemId));
  if (!current) return;
  const rows = workoutItems(current.workout_id);
  const ids = shift(rows, itemId, direction);
  if (ids) await reorder("workout_exercises", rows, ids);
}

export async function addWorkoutSet(itemId) {
  const sets = workoutSets(itemId);
  const last = sets[sets.length - 1];
  await commit([
    {
      table: "workout_sets",
      row: { id: uid(), workout_exercise_id: itemId, position: nextPosition(sets), weight_kg: last?.weight_kg ?? null, reps: last?.reps ?? null, done_at: null, created_at: now(), deleted_at: null }
    }
  ]);
}

export async function updateWorkoutSet(id, patch) {
  const current = alive(cache.workout_sets.get(id));
  if (current) await save([{ table: "workout_sets", row: { ...current, ...patch } }]);
}

export async function deleteWorkoutSet(id) {
  const current = alive(cache.workout_sets.get(id));
  if (current) await commit([removal("workout_sets", current, now())]);
}

export async function toggleWorkoutSet(id) {
  const current = alive(cache.workout_sets.get(id));
  if (!current) return false;
  const completing = !current.done_at;
  await save([{ table: "workout_sets", row: { ...current, done_at: completing ? now() : null } }]);
  return completing;
}

function workoutRemoval(row, stamp) {
  return [removal("workouts", row, stamp), ...listed(index().workoutItems, row.id).flatMap((item) => itemRemoval(item, stamp))];
}

export async function discardWorkout(id, quiet = false) {
  const current = workout(id);
  if (current) await commit(workoutRemoval(current, now()), quiet);
}

function cardEntries(exerciseId, sets, stamp) {
  const current = setsOf(exerciseId);
  const entries = current.slice(sets.length).map((set) => removal("exercise_sets", set, stamp));
  sets.forEach((set, position) => {
    const existing = current[position];
    if (!existing) {
      entries.push({ table: "exercise_sets", row: { id: uid(), exercise_id: exerciseId, position, weight_kg: set.weight_kg, reps: set.reps, created_at: stamp, deleted_at: null } });
    } else if (existing.position !== position || existing.weight_kg !== set.weight_kg || existing.reps !== set.reps) {
      entries.push({ table: "exercise_sets", row: { ...existing, position, weight_kg: set.weight_kg, reps: set.reps } });
    }
  });
  return entries;
}

export async function finishWorkout(id) {
  const current = workout(id);
  if (!current || current.finished_at) return null;
  const stamp = now();
  const done = new Map();
  const entries = [];
  for (const item of listed(index().workoutItems, id)) {
    const sets = workoutSets(item.id);
    const kept = sets.filter((set) => set.done_at);
    if (kept.length === 0 || !exercise(item.exercise_id)) {
      entries.push(...itemRemoval(item, stamp));
      continue;
    }
    sets.filter((set) => !set.done_at).forEach((set) => entries.push(removal("workout_sets", set, stamp)));
    done.getOrInsert(item.exercise_id, []).push(...kept);
  }
  if (done.size === 0) {
    await commit(workoutRemoval(current, stamp));
    return "discarded";
  }
  const finished = isActive(current) ? stamp : lastActivity(current);
  entries.push({ table: "workouts", row: { ...current, finished_at: finished } });
  for (const [exerciseId, sets] of done) entries.push(...cardEntries(exerciseId, sets, stamp));
  await commit(entries);
  return "finished";
}

export async function addFinishedWorkoutSet(itemId) {
  const item = alive(cache.workout_exercises.get(itemId));
  const owner = item && workout(item.workout_id);
  if (!item || !owner || !owner.finished_at) return;
  const sets = workoutSets(itemId);
  const done = sets.filter((set) => set.done_at);
  const last = done[done.length - 1];
  await commit([
    {
      table: "workout_sets",
      row: {
        id: uid(),
        workout_exercise_id: itemId,
        position: nextPosition(sets),
        weight_kg: last?.weight_kg ?? null,
        reps: last?.reps ?? null,
        done_at: owner.finished_at,
        created_at: now(),
        deleted_at: null
      }
    }
  ]);
}

export async function restoreRow(table, id) {
  const key = `${table}:${id}`;
  const current = cache[table]?.get(id) || undoSnapshots.get(key);
  if (!current || !current.deleted_at) return false;
  if (table === "exercise_sets" && !exercise(current.exercise_id)) return false;
  if (table === "program_exercises") {
    if (!program(current.program_id) || !exercise(current.exercise_id)) return false;
    if (programItems(current.program_id).some((item) => item.exercise_id === current.exercise_id)) return false;
  }
  if (table === "workout_sets") {
    const parent = alive(cache.workout_exercises.get(current.workout_exercise_id));
    if (!parent || !workout(parent.workout_id) || !exercise(parent.exercise_id)) return false;
  }
  const updated_at = Math.max(now(), (current.updated_at || 0) + 1, (current.deleted_at || 0) + 1);
  await commit([{ table, row: { ...current, deleted_at: null, updated_at } }]);
  undoSnapshots.delete(key);
  return true;
}

export async function restoreFinishedSet(itemId, setId) {
  const itemKey = `workout_exercises:${itemId}`;
  const setKey = `workout_sets:${setId}`;
  const item = cache.workout_exercises.get(itemId) || undoSnapshots.get(itemKey);
  if (!item || !workout(item.workout_id) || !exercise(item.exercise_id)) return;
  const entries = [];
  if (item.deleted_at) {
    const updated_at = Math.max(now(), (item.updated_at || 0) + 1, (item.deleted_at || 0) + 1);
    entries.push({ table: "workout_exercises", row: { ...item, deleted_at: null, updated_at } });
  }
  const set = cache.workout_sets.get(setId) || undoSnapshots.get(setKey);
  if (set && set.deleted_at) {
    const updated_at = Math.max(now(), (set.updated_at || 0) + 1, (set.deleted_at || 0) + 1);
    entries.push({ table: "workout_sets", row: { ...set, deleted_at: null, updated_at } });
  }
  if (entries.length) {
    await commit(entries);
    undoSnapshots.delete(itemKey);
    undoSnapshots.delete(setKey);
  }
}

export async function deleteFinishedWorkoutSet(workoutId, itemId, setId) {
  const row = workout(workoutId);
  const item = alive(cache.workout_exercises.get(itemId));
  const set = alive(cache.workout_sets.get(setId));
  if (!row || !item || !set) return null;
  const stamp = now();
  const remaining = workoutSets(itemId).filter((other) => other.done_at && other.id !== setId);
  if (remaining.length > 0) {
    await commit([removal("workout_sets", set, stamp)]);
    return "set";
  }
  const hasOther = workoutItems(workoutId).some((other) => other.id !== itemId && workoutSets(other.id).some((entry) => entry.done_at));
  if (hasOther) {
    await commit(itemRemoval(item, stamp));
    return "exercise";
  }
  await commit(workoutRemoval(row, stamp), true);
  return "workout";
}

export async function updateWorkoutDuration(workoutId, minutes) {
  const row = workout(workoutId);
  if (!row || !row.finished_at) return;
  const clamped = Math.max(1, Math.min(720, Math.round(minutes)));
  await commit([{ table: "workouts", row: { ...row, finished_at: row.started_at + clamped * 60000 } }]);
}

function hasNewerDone(exerciseId, startedAt, exceptId) {
  for (const item of listed(index().exerciseItems, exerciseId)) {
    if (item.workout_id === exceptId) continue;
    const owner = workout(item.workout_id);
    if (owner && owner.started_at > startedAt && workoutSets(item.id).some((set) => set.done_at)) return true;
  }
  return false;
}

async function closeForgotten(row) {
  const stamp = now();
  const done = new Map();
  const entries = [];
  for (const item of listed(index().workoutItems, row.id)) {
    const sets = workoutSets(item.id);
    const kept = sets.filter((set) => set.done_at);
    if (kept.length === 0 || !exercise(item.exercise_id)) {
      entries.push(...itemRemoval(item, stamp));
      continue;
    }
    sets.filter((set) => !set.done_at).forEach((set) => entries.push(removal("workout_sets", set, stamp)));
    done.getOrInsert(item.exercise_id, []).push(...kept);
  }
  if (done.size === 0) {
    await commit(workoutRemoval(row, stamp));
    return;
  }
  entries.push({ table: "workouts", row: { ...row, finished_at: lastActivity(row) } });
  for (const [exerciseId, sets] of done) {
    if (!hasNewerDone(exerciseId, row.started_at, row.id)) entries.push(...cardEntries(exerciseId, sets, stamp));
  }
  await commit(entries);
}

async function settleStale() {
  const stale = rowsOf("workouts")
    .filter((row) => !row.finished_at && !isActive(row))
    .sort((a, b) => a.started_at - b.started_at);
  for (const row of stale) await closeForgotten(row);
}

function finishedSessions() {
  const sessions = [];
  for (const row of rowsOf("workouts")) {
    if (!row.finished_at) continue;
    const entries = [];
    for (const item of listed(index().workoutItems, row.id)) {
      const owner = exercise(item.exercise_id);
      if (!owner) continue;
      const sets = workoutSets(item.id).filter((set) => set.done_at);
      if (sets.length) entries.push({ item, exercise: owner, sets });
    }
    if (entries.length) sessions.push({ workout: row, entries });
  }
  return sessions.sort((a, b) => a.workout.started_at - b.workout.started_at);
}

export const workoutHistory = () => finishedSessions().reverse();

export function finishedWorkout(id) {
  return finishedSessions().find((session) => session.workout.id === id) || null;
}

function bucket(sessions, from, to) {
  const totals = { workouts: 0, sets: 0, byGroup: {} };
  for (const { workout: row, entries } of sessions) {
    if (row.started_at < from || row.started_at >= to) continue;
    totals.workouts += 1;
    for (const { exercise: owner, sets } of entries) {
      totals.sets += sets.length;
      totals.byGroup[owner.muscle_group] = (totals.byGroup[owner.muscle_group] || 0) + sets.length;
    }
  }
  return totals;
}

export function recentBreakdown() {
  const sessions = finishedSessions();
  const end = dayStart(now(), 1);
  const middle = dayStart(now(), 1 - BREAKDOWN_DAYS);
  const current = bucket(sessions, middle, end);
  const elapsed = sessions.length ? daysBetween(sessions[0].workout.started_at, middle) : 0;
  const span = Math.max(0, Math.min(BREAKDOWN_WEEKS, Math.floor(elapsed / BREAKDOWN_DAYS)));
  if (span === 0) return { current, baseline: null };
  const before = bucket(sessions, dayStart(now(), 1 - BREAKDOWN_DAYS - span * BREAKDOWN_DAYS), middle);
  return {
    current,
    baseline: { workouts: before.workouts / span, sets: before.sets / span, byGroup: Object.fromEntries(Object.entries(before.byGroup).map(([group, value]) => [group, value / span])) }
  };
}

const heavier = (a, b) => (a.weight_kg || 0) - (b.weight_kg || 0) || (a.reps || 0) - (b.reps || 0);

const setValue = (set) => ((set.weight_kg || 0) > 0 ? set.weight_kg : set.reps || 0);

export function exerciseProgress() {
  const byExercise = new Map();
  for (const { workout: row, entries } of finishedSessions()) {
    for (const { exercise: owner, sets } of entries) {
      const best = sets.reduce((top, set) => (heavier(set, top) > 0 ? set : top));
      const list = byExercise.getOrInsert(owner.id, []);
      const last = list[list.length - 1];
      if (last && last.workout === row.id) {
        if (heavier(best, last.best) > 0) Object.assign(last, { best, value: setValue(best) });
      } else {
        list.push({ workout: row.id, at: row.started_at, best, value: setValue(best) });
      }
    }
  }
  return [...byExercise]
    .map(([id, sessions]) => ({ exercise: exercise(id), sessions }))
    .sort((a, b) => b.sessions[b.sessions.length - 1].at - a.sessions[a.sessions.length - 1].at);
}

const BACKUP_COLUMNS = {
  exercises: ["id", "name", "muscle_group", "settings", "notes", "rest_seconds", "position", "created_at"],
  exercise_sets: ["id", "exercise_id", "position", "weight_kg", "reps", "created_at"],
  programs: ["id", "title", "position", "created_at"],
  program_exercises: ["id", "program_id", "exercise_id", "position", "created_at"],
  workouts: ["id", "program_id", "title", "started_at", "finished_at", "created_at"],
  workout_exercises: ["id", "workout_id", "exercise_id", "position", "created_at"],
  workout_sets: ["id", "workout_exercise_id", "position", "weight_kg", "reps", "done_at", "created_at"]
};

const BACKUP_PARENTS = {
  exercise_sets: [["exercise_id", "exercises"]],
  program_exercises: [["program_id", "programs"], ["exercise_id", "exercises"]],
  workout_exercises: [["workout_id", "workouts"], ["exercise_id", "exercises"]],
  workout_sets: [["workout_exercise_id", "workout_exercises"]]
};

const BACKUP_VALID = {
  exercises: (row) => typeof row.name === "string" && row.name.trim() !== "" && typeof row.muscle_group === "string" && row.muscle_group !== "" && Number.isFinite(row.position),
  programs: (row) => typeof row.title === "string" && row.title.trim() !== "" && Number.isFinite(row.position),
  workouts: (row) => Number.isFinite(row.started_at) && Number.isFinite(row.finished_at)
};

export function planImport(payload) {
  const data = payload && payload.data;
  if (!data || typeof data !== "object" || !Object.keys(BACKUP_COLUMNS).some((table) => Array.isArray(data[table]))) return null;
  const adding = Object.fromEntries(Object.keys(BACKUP_COLUMNS).map((table) => [table, new Map()]));
  const present = (table, id) => adding[table].has(id) || Boolean(alive(cache[table].get(id)));
  for (const [table, columns] of Object.entries(BACKUP_COLUMNS)) {
    for (const raw of Array.isArray(data[table]) ? data[table] : []) {
      if (!raw || typeof raw.id !== "string" || !raw.id || raw.deleted_at || alive(cache[table].get(raw.id)) || !Number.isFinite(raw.created_at)) continue;
      const row = Object.fromEntries(columns.map((column) => [column, raw[column] ?? null]));
      row.deleted_at = null;
      const valid = BACKUP_VALID[table] ? BACKUP_VALID[table](row) : Number.isFinite(row.position);
      if (valid && (BACKUP_PARENTS[table] || []).every(([column, parent]) => present(parent, row[column]))) adding[table].set(row.id, row);
    }
  }
  const { order, names } = groups();
  const backupOrder = Array.isArray(data.groups?.order) ? data.groups.order : [];
  const backupNames = data.groups && data.groups.names && typeof data.groups.names === "object" ? data.groups.names : {};
  const candidates = [...new Set([...backupOrder, ...[...adding.exercises.values()].map((row) => row.muscle_group)])];
  const added = candidates.filter(
    (id) => !order.includes(id) && typeof backupNames[id] === "string" && backupNames[id].trim()
  );
  return {
    entries: Object.keys(BACKUP_COLUMNS).flatMap((table) => [...adding[table].values()].map((row) => ({ table, row }))),
    groups: added.length ? { order: [...order, ...added], names: { ...names, ...Object.fromEntries(added.map((id) => [id, backupNames[id].trim()])) } } : null,
    counts: { exercises: adding.exercises.size, sets: adding.exercise_sets.size, programs: adding.programs.size, workouts: adding.workouts.size }
  };
}

export async function applyImport(plan) {
  if (plan.groups) await saveGroups(plan.groups.order, plan.groups.names, plan.entries);
  else await commit(plan.entries);
}

export async function exportData() {
  const data = {};
  for (const [table, columns] of Object.entries(BACKUP_COLUMNS)) {
    const rows = (await readAll(table)).filter((row) => !row.deleted_at);
    data[table] = rows.map((row) => Object.fromEntries(columns.map((column) => [column, row[column] ?? null])));
  }
  data.groups = groups();
  return { exportedAt: new Date().toISOString(), data };
}
