ALTER TABLE exercise_sets DROP COLUMN done_at;

CREATE TABLE programs (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  position INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  rev INTEGER NOT NULL
);

CREATE TABLE program_exercises (
  id TEXT PRIMARY KEY,
  program_id TEXT NOT NULL,
  exercise_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  rev INTEGER NOT NULL
);

CREATE TABLE workouts (
  id TEXT PRIMARY KEY,
  program_id TEXT,
  title TEXT,
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  created_at INTEGER NOT NULL,
  rev INTEGER NOT NULL
);

CREATE TABLE workout_exercises (
  id TEXT PRIMARY KEY,
  workout_id TEXT NOT NULL,
  exercise_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  rev INTEGER NOT NULL
);

CREATE TABLE workout_sets (
  id TEXT PRIMARY KEY,
  workout_exercise_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  weight_kg REAL,
  reps INTEGER,
  done_at INTEGER,
  created_at INTEGER NOT NULL,
  rev INTEGER NOT NULL
);

CREATE INDEX programs_rev_id ON programs (rev, id);
CREATE INDEX program_exercises_rev_id ON program_exercises (rev, id);
CREATE INDEX workouts_rev_id ON workouts (rev, id);
CREATE INDEX workout_exercises_rev_id ON workout_exercises (rev, id);
CREATE INDEX workout_sets_rev_id ON workout_sets (rev, id);
