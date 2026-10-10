CREATE TABLE prefs (
  id TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  rev INTEGER NOT NULL
);

CREATE INDEX prefs_rev_id ON prefs (rev, id);
