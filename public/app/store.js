import { TABLES, readAll, writeRows, prune } from "./db.js";
import { scheduleSync, syncEvents } from "./sync.js";
import { t, muscleGroupName, dayStart, daysBetween } from "./i18n.js";

export const MUSCLE_GROUPS = ["Back", "LowerBack", "Chest", "Quads", "Hamstrings", "Calves", "Shoulders", "Traps", "Biceps", "Triceps", "Forearms", "Abs", "Adductors", "Abductors", "Glutes", "Neck", "Cardio"];

export const storeEvents = new EventTarget();

const ACTIVE_WINDOW_MS = 12 * 3600000;
const DEFAULT_REST = 120;
const GROUPS = "groups";

const cache = Object.fromEntries(TABLES.map((table) => [table, new Map()]));
let indexes = null;

const uid = () => crypto.randomUUID();
const now = () => Date.now();
const byPosition = (a, b) => a.position - b.position || a.created_at - b.created_at;
const alive = (row) => (row && !row.deleted_at ? row : null);
const rowsOf = (table) => [...cache[table].values()].filter((row) => !row.deleted_at);
const nextPosition = (rows) => (rows.length ? rows[rows.length - 1].position + 1 : 0);
const removal = (table, row, stamp) => ({ table, row: { ...row, deleted_at: stamp } });

function groupBy(table, key) {
  const map = new Map();
  for (const row of rowsOf(table)) {
    const rows = map.get(row[key]);
    if (rows) rows.push(row);
    else map.set(row[key], [row]);
  }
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

async function commit(entries) {
  if (entries.length === 0) return;
  for (const entry of entries) cache[entry.table].set(entry.row.id, entry.row);
  indexes = null;
  await writeRows(entries);
  storeEvents.dispatchEvent(new CustomEvent("changed"));
  scheduleSync();
}

let hydrating = Promise.resolve();

async function hydrate() {
  for (const table of TABLES) cache[table] = new Map((await readAll(table)).map((row) => [row.id, row]));
  indexes = null;
}

export async function initStore() {
  await hydrate();
  prune().catch(() => {});
  syncEvents.addEventListener("changed", () => {
    hydrating = hydrate().then(() => storeEvents.dispatchEvent(new CustomEvent("changed")));
  });
  syncEvents.addEventListener("synced", async () => {
    await hydrating;
    await settleStale();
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

export function lastDone(exerciseId) {
  let latest = 0;
  for (const item of listed(index().exerciseItems, exerciseId)) {
    const row = workout(item.workout_id);
    if (!row || !row.finished_at) continue;
    for (const set of workoutSets(item.id)) if (set.done_at > latest) latest = set.done_at;
  }
  return latest || null;
}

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
    position: siblings.length ? siblings[siblings.length - 1].position + 1 : 0,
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
    const siblings = exercisesIn(patch.muscle_group);
    next.position = siblings.length ? siblings[siblings.length - 1].position + 1 : 0;
  }
  await commit([{ table: "exercises", row: next }]);
}

export async function deleteExercise(id) {
  const current = exercise(id);
  if (!current) return;
  await commit(exercisesRemoval([current], now()));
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

export function lastTrained(programId) {
  let latest = 0;
  for (const { workout: row } of finishedSessions()) if (row.program_id === programId && row.started_at > latest) latest = row.started_at;
  return latest || null;
}

export const workout = (id) => alive(cache.workouts.get(id));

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
  if (!workout(workoutId) || !exercise(exerciseId) || workoutItems(workoutId).some((item) => item.exercise_id === exerciseId)) return;
  await commit(itemEntries(workoutId, exerciseId, nextPosition(listed(index().workoutItems, workoutId)), now()));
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
  const rows = listed(index().workoutItems, current.workout_id);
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
  if (current) await commit([{ table: "workout_sets", row: { ...current, ...patch } }]);
}

export async function deleteWorkoutSet(id) {
  const current = alive(cache.workout_sets.get(id));
  if (current) await commit([removal("workout_sets", current, now())]);
}

export async function toggleWorkoutSet(id) {
  const current = alive(cache.workout_sets.get(id));
  if (!current) return false;
  const completing = !current.done_at;
  await commit([{ table: "workout_sets", row: { ...current, done_at: completing ? now() : null } }]);
  return completing;
}

function workoutRemoval(row, stamp) {
  return [removal("workouts", row, stamp), ...listed(index().workoutItems, row.id).flatMap((item) => itemRemoval(item, stamp))];
}

export async function discardWorkout(id) {
  const current = workout(id);
  if (current) await commit(workoutRemoval(current, now()));
}

function cardEntries(exerciseId, sets, stamp) {
  const current = setsOf(exerciseId);
  const entries = [];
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
    done.set(item.exercise_id, [...(done.get(item.exercise_id) || []), ...kept]);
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

async function closeForgotten(row) {
  const stamp = now();
  const entries = [{ table: "workouts", row: { ...row, finished_at: lastActivity(row) } }];
  for (const item of listed(index().workoutItems, row.id)) {
    const sets = workoutSets(item.id).filter((set) => set.done_at);
    if (sets.length && exercise(item.exercise_id)) entries.push(...cardEntries(item.exercise_id, sets, stamp));
  }
  await commit(entries);
}

async function settleStale() {
  for (const row of rowsOf("workouts")) if (!row.finished_at && !isActive(row)) await closeForgotten(row);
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

export function recentBreakdown(days = 7, weeks = 4) {
  const sessions = finishedSessions();
  const end = dayStart(now(), 1);
  const middle = dayStart(now(), 1 - days);
  const current = bucket(sessions, middle, end);
  const elapsed = sessions.length ? daysBetween(sessions[0].workout.started_at, middle) : 0;
  const span = Math.max(0, Math.min(weeks, Math.floor(elapsed / days)));
  if (span === 0) return { current, baseline: null };
  const before = bucket(sessions, dayStart(now(), 1 - days - span * days), middle);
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
      const list = byExercise.get(owner.id) || [];
      const last = list[list.length - 1];
      if (last && last.workout === row.id) {
        if (heavier(best, last.best) > 0) Object.assign(last, { best, value: setValue(best) });
      } else {
        list.push({ workout: row.id, at: row.started_at, best, value: setValue(best) });
      }
      byExercise.set(owner.id, list);
    }
  }
  return [...byExercise]
    .map(([id, sessions]) => {
      const weighted = (sessions[sessions.length - 1].best.weight_kg || 0) > 0;
      return { exercise: exercise(id), sessions: sessions.filter((session) => ((session.best.weight_kg || 0) > 0) === weighted) };
    })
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
      if (!raw || typeof raw.id !== "string" || !raw.id || raw.deleted_at || cache[table].has(raw.id) || !Number.isFinite(raw.created_at)) continue;
      const row = Object.fromEntries(columns.map((column) => [column, raw[column] ?? null]));
      row.deleted_at = null;
      const valid = BACKUP_VALID[table] ? BACKUP_VALID[table](row) : Number.isFinite(row.position);
      if (valid && (BACKUP_PARENTS[table] || []).every(([column, parent]) => present(parent, row[column]))) adding[table].set(row.id, row);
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
    const live = (await readAll(table)).filter((row) => !row.deleted_at);
    data[table] = live.map((row) => Object.fromEntries(columns.map((column) => [column, row[column] ?? null])));
  }
  data.groups = groups();
  return { exportedAt: new Date().toISOString(), data };
}
