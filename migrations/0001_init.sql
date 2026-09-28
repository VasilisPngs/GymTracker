CREATE TABLE exercises (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  muscle_group TEXT NOT NULL,
  settings TEXT,
  notes TEXT,
  rest_seconds INTEGER,
  position INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  rev INTEGER NOT NULL
);

CREATE TABLE exercise_sets (
  id TEXT PRIMARY KEY,
  exercise_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  weight_kg REAL,
  reps INTEGER,
  done_at INTEGER,
  created_at INTEGER NOT NULL,
  rev INTEGER NOT NULL
);

CREATE TABLE sync_rev (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  value INTEGER NOT NULL,
  deletions INTEGER NOT NULL DEFAULT 1
);

INSERT INTO sync_rev (id, value) VALUES (1, 0);

CREATE TABLE errors (
  id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL,
  kind TEXT NOT NULL,
  message TEXT NOT NULL,
  stack TEXT,
  route TEXT,
  agent TEXT
);

CREATE INDEX exercises_rev_id ON exercises (rev, id);
CREATE INDEX exercise_sets_rev_id ON exercise_sets (rev, id);
CREATE INDEX errors_at ON errors (at);
