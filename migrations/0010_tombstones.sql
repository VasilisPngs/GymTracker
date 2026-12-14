CREATE TABLE tombstones (
  table_name TEXT NOT NULL,
  id TEXT NOT NULL,
  deleted_at INTEGER NOT NULL,
  PRIMARY KEY (table_name, id)
);

CREATE INDEX tombstones_deleted_at ON tombstones (deleted_at);
