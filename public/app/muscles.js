export const MUSCLE_GROUPS = [
  "Chest",
  "Back",
  "LowerBack",
  "Shoulders",
  "Traps",
  "Neck",
  "Biceps",
  "Triceps",
  "Forearms",
  "Quads",
  "Hamstrings",
  "Glutes",
  "Adductors",
  "Abductors",
  "Calves",
  "Abs"
];

export const SYNERGISTS = {
  Chest: ["Back", "Shoulders", "Triceps"],
  Back: ["Shoulders", "Traps", "Biceps", "Triceps", "Forearms"],
  LowerBack: ["Quads", "Hamstrings", "Glutes", "Adductors"],
  Shoulders: ["Chest", "Back", "Traps", "Triceps"],
  Traps: ["Back", "Shoulders", "Biceps", "Forearms"],
  Neck: ["Traps"],
  Biceps: ["Back", "Forearms"],
  Triceps: ["Chest", "Shoulders"],
  Forearms: ["Biceps"],
  Quads: ["Glutes", "Adductors"],
  Hamstrings: ["Glutes", "Adductors", "Calves"],
  Glutes: ["Quads", "Hamstrings", "Adductors", "Abductors"],
  Adductors: [],
  Abductors: ["Glutes"],
  Calves: [],
  Abs: ["Quads"]
};

export function secondaryOf(exercise) {
  if (!exercise.secondary) return [];
  const allowed = SYNERGISTS[exercise.muscle_group] || [];
  const groups = new Set(exercise.secondary.split(",").map((target) => target.split(".")[0]));
  return allowed.filter((group) => groups.has(group));
}

export const nameKey = (name) => name.trim().normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase().replace(/\s+/g, " ");
