DELETE FROM exercise_sets WHERE deleted_at IS NOT NULL;
DELETE FROM exercises WHERE deleted_at IS NOT NULL;
DELETE FROM exercise_sets WHERE exercise_id NOT IN (SELECT id FROM exercises);

ALTER TABLE exercise_sets DROP COLUMN deleted_at;
ALTER TABLE exercises DROP COLUMN deleted_at;

ALTER TABLE sync_rev ADD COLUMN deletions INTEGER NOT NULL DEFAULT 1;
