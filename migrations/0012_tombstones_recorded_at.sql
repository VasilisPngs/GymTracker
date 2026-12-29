ALTER TABLE tombstones ADD COLUMN recorded_at INTEGER NOT NULL DEFAULT 0;
UPDATE tombstones SET recorded_at = deleted_at WHERE recorded_at = 0;
CREATE INDEX tombstones_recorded_at ON tombstones (recorded_at);
