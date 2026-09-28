import { t, tn } from "./i18n.js";
import { formatDuration } from "./dom.js";
import { unit, toUnit, fromUnit, weightStep, formatWeight, distanceUnit, toDistance, fromDistance, distanceStep, formatDistance } from "./units.js";

export const EXERCISE_TYPES = ["weight_reps", "bodyweight", "duration", "distance_duration", "weight_distance"];
export const CARDIO = "Cardio";

const TYPE_LABELS = {
  weight_reps: "typeWeightReps",
  bodyweight: "typeBodyweight",
  duration: "typeDuration",
  distance_duration: "typeDistanceDuration",
  weight_distance: "typeWeightDistance"
};

export const typeOf = (exercise) => (exercise && EXERCISE_TYPES.includes(exercise.type) ? exercise.type : "weight_reps");
export const typeName = (type) => t(TYPE_LABELS[type]);
export const isCardio = (type) => type === "distance_duration";
export const canSwitch = (from, to) => from === to || (["weight_reps", "bodyweight"].includes(from) && ["weight_reps", "bodyweight"].includes(to));

export function hasValue(set, type) {
  if (type === "duration") return set.duration_seconds > 0;
  if (type === "distance_duration") return set.distance_m > 0 || set.duration_seconds > 0;
  if (type === "weight_distance") return set.distance_m > 0;
  return set.reps > 0;
}

const RANK = {
  weight_reps: [(set) => set.weight_kg || 0, (set) => set.reps || 0],
  bodyweight: [(set) => set.weight_kg || 0, (set) => set.reps || 0],
  duration: [(set) => set.duration_seconds || 0, (set) => set.weight_kg || 0],
  distance_duration: [(set) => set.distance_m || 0, (set) => -(set.duration_seconds || 0)],
  weight_distance: [(set) => set.weight_kg || 0, (set) => set.distance_m || 0]
};

export function compare(a, b, type) {
  for (const key of RANK[type]) {
    const delta = key(a) - key(b);
    if (delta !== 0) return delta;
  }
  return 0;
}

export function measure(set, type) {
  if (type === "bodyweight") return set.reps || 0;
  if (type === "duration") return set.duration_seconds || 0;
  if (type === "distance_duration") return set.distance_m || set.duration_seconds || 0;
  if (type === "weight_distance") return (set.weight_kg || 0) * (set.distance_m || 0);
  return (set.weight_kg || 0) * (set.reps || 0) || set.reps || 0;
}

const signed = (kg) => (kg > 0 ? `+${formatWeight(kg)}` : `−${formatWeight(-kg)}`);
const joined = (...parts) => parts.filter(Boolean).join(" · ");

export function setLabel(set, type) {
  const weight = set.weight_kg || 0;
  if (type === "bodyweight") return joined(tn(set.reps || 0, "rep"), weight ? signed(weight) : null);
  if (type === "duration") return joined(formatDuration(set.duration_seconds || 0), weight > 0 ? formatWeight(weight) : null);
  if (type === "distance_duration") return joined(set.distance_m > 0 ? formatDistance(set.distance_m, "long") : null, set.duration_seconds > 0 ? formatDuration(set.duration_seconds) : null);
  if (type === "weight_distance") return joined(weight > 0 ? formatWeight(weight) : null, set.distance_m > 0 ? formatDistance(set.distance_m, "short") : null);
  return weight > 0 ? `${formatWeight(weight)} × ${set.reps || 0}` : tn(set.reps || 0, "rep");
}

function shortLabel(set, type) {
  const weight = set.weight_kg || 0;
  if (type === "weight_reps") return weight > 0 ? `${set.reps || 0} @ ${formatWeight(weight)}` : `${set.reps || 0}`;
  if (type === "bodyweight") return weight ? `${set.reps || 0} @ ${signed(weight)}` : `${set.reps || 0}`;
  return setLabel(set, type);
}

export function describeSets(sets, type) {
  const groups = [];
  for (const set of sets) {
    const text = shortLabel(set, type);
    const last = groups[groups.length - 1];
    if (last && last.text === text) last.count += 1;
    else groups.push({ text, count: 1 });
  }
  const compact = type === "weight_reps" || type === "bodyweight";
  return groups.map((group) => (compact ? `${group.count}×${group.text}` : group.count > 1 ? `${group.count}× ${group.text}` : group.text)).join(" · ");
}

export function planText(item, type) {
  const sets = item.target_sets;
  const weight = item.target_weight_kg;
  const rest = item.rest_seconds ? formatDuration(item.rest_seconds) : null;
  const times = (value) => (value ? (sets ? `${sets} × ${value}` : value) : sets ? tn(sets, "set") : null);
  if (type === "bodyweight") return joined(times(item.target_reps), weight ? signed(weight) : null, rest);
  if (type === "duration") return joined(times(item.target_duration_seconds ? formatDuration(item.target_duration_seconds) : null), weight > 0 ? formatWeight(weight) : null, rest);
  if (type === "distance_duration") {
    return joined(
      sets > 1 ? tn(sets, "set") : null,
      item.target_distance_m ? formatDistance(item.target_distance_m, "long") : null,
      item.target_duration_seconds ? formatDuration(item.target_duration_seconds) : null,
      rest
    );
  }
  if (type === "weight_distance") return joined(times(item.target_distance_m ? formatDistance(item.target_distance_m, "short") : null), weight > 0 ? formatWeight(weight) : null, rest);
  return joined(times(item.target_reps), weight > 0 ? formatWeight(weight) : null, rest);
}

const FIELDS = {
  weight: {
    column: "weight_kg",
    target: "target_weight_kg",
    label: () => t("colWeight", { unit: unit() }),
    read: (value) => toUnit(value),
    write: (value) => fromUnit(value),
    step: () => weightStep(),
    min: 0,
    options: { decimal: true }
  },
  signed: {
    column: "weight_kg",
    target: "target_weight_kg",
    label: () => t("colSignedWeight", { unit: unit() }),
    read: (value) => toUnit(value),
    write: (value) => fromUnit(value),
    step: () => weightStep(),
    min: -1000,
    options: { decimal: true }
  },
  reps: {
    column: "reps",
    target: "target_reps",
    label: () => t("colReps"),
    read: (value) => value,
    write: (value) => value,
    step: () => 1,
    min: 0,
    options: {}
  },
  time: {
    column: "duration_seconds",
    target: "target_duration_seconds",
    label: () => t("colTime"),
    read: (value) => value,
    write: (value) => value,
    step: () => 15,
    min: 0,
    options: { duration: true }
  },
  cardioTime: {
    column: "duration_seconds",
    target: "target_duration_seconds",
    label: () => t("colTime"),
    read: (value) => value,
    write: (value) => value,
    step: () => 60,
    min: 0,
    options: { duration: true }
  },
  longDistance: {
    column: "distance_m",
    target: "target_distance_m",
    label: () => t("colDistance", { unit: distanceUnit("long") }),
    read: (value) => toDistance(value, "long"),
    write: (value) => fromDistance(value, "long"),
    step: () => distanceStep("long"),
    min: 0,
    options: { decimal: true }
  },
  shortDistance: {
    column: "distance_m",
    target: "target_distance_m",
    label: () => t("colDistance", { unit: distanceUnit("short") }),
    read: (value) => toDistance(value, "short"),
    write: (value) => fromDistance(value, "short"),
    step: () => distanceStep("short"),
    min: 0,
    options: { decimal: true }
  }
};

const TYPE_FIELDS = {
  weight_reps: ["weight", "reps"],
  bodyweight: ["signed", "reps"],
  duration: ["weight", "time"],
  distance_duration: ["longDistance", "cardioTime"],
  weight_distance: ["weight", "shortDistance"]
};

export const fieldsFor = (type) => TYPE_FIELDS[type].map((name) => FIELDS[name]);

export function recordFor(type, sets) {
  if (type === "duration") return { label: t("longestTime"), pick: (set) => set.duration_seconds || 0, format: (value) => formatDuration(value) };
  if (type === "distance_duration") {
    return { label: t("longestDistance", { unit: distanceUnit("long") }), pick: (set) => set.distance_m || 0, format: (value) => String(toDistance(value, "long")) };
  }
  if (type === "weight_distance" || (type === "weight_reps" && sets.some((set) => set.weight_kg > 0))) {
    return { label: t("heaviest", { unit: unit() }), pick: (set) => set.weight_kg || 0, format: (value) => String(toUnit(value)) };
  }
  return { label: t("mostReps"), pick: (set) => set.reps || 0, format: (value) => String(value) };
}
