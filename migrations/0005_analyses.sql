CREATE TABLE analyses (
  workout_id TEXT PRIMARY KEY,
  facts TEXT NOT NULL,
  summary TEXT NOT NULL,
  notes TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX workout_exercises_workout ON workout_exercises (workout_id);
CREATE INDEX workout_exercises_exercise ON workout_exercises (exercise_id);
CREATE INDEX workout_sets_item ON workout_sets (workout_exercise_id);
