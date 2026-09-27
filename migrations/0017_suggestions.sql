CREATE TABLE suggestions (
  key TEXT PRIMARY KEY,
  muscle_group TEXT,
  region TEXT,
  secondary TEXT,
  model TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
