ALTER TABLE tombstones ADD COLUMN rev INTEGER NOT NULL DEFAULT 0;
CREATE INDEX tombstones_rev ON tombstones (rev);
