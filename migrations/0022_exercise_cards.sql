ALTER TABLE exercises ADD COLUMN settings TEXT;
ALTER TABLE exercises ADD COLUMN notes TEXT;
ALTER TABLE exercises ADD COLUMN rest_seconds INTEGER;
ALTER TABLE exercises ADD COLUMN position INTEGER NOT NULL DEFAULT 0;

CREATE TABLE exercise_sets (
  id TEXT PRIMARY KEY,
  exercise_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  weight_kg REAL,
  reps INTEGER,
  done_at INTEGER,
  created_at INTEGER NOT NULL,
  deleted_at INTEGER,
  rev INTEGER NOT NULL
);

CREATE INDEX exercise_sets_rev_id ON exercise_sets (rev, id);

UPDATE sync_rev SET value = value + 1 WHERE id = 1;

CREATE TABLE migration_latest_link AS
SELECT exercise_id, link_id, rest_after_seconds, notes FROM (
  SELECT we.exercise_id, we.id AS link_id, we.rest_after_seconds, we.notes,
    ROW_NUMBER() OVER (PARTITION BY we.exercise_id ORDER BY w.performed_on DESC, w.created_at DESC, we.position) AS rank
  FROM workout_exercises we
  JOIN workouts w ON w.id = we.workout_id
  WHERE we.deleted_at IS NULL AND w.deleted_at IS NULL AND w.finished_at IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM sets s
      WHERE s.workout_exercise_id = we.id AND s.deleted_at IS NULL AND s.is_warmup = 0 AND s.completed_at IS NOT NULL
    )
)
WHERE rank = 1;

INSERT INTO exercise_sets (id, exercise_id, position, weight_kg, reps, done_at, created_at, deleted_at, rev)
SELECT lower(hex(randomblob(16))), l.exercise_id,
  ROW_NUMBER() OVER (PARTITION BY l.exercise_id ORDER BY s.position) - 1,
  s.weight_kg, s.reps, s.completed_at, s.created_at, NULL,
  (SELECT value FROM sync_rev WHERE id = 1)
FROM migration_latest_link l
JOIN exercises e ON e.id = l.exercise_id AND e.deleted_at IS NULL
JOIN sets s ON s.workout_exercise_id = l.link_id AND s.deleted_at IS NULL AND s.is_warmup = 0;

UPDATE exercises SET
  notes = (SELECT l.notes FROM migration_latest_link l WHERE l.exercise_id = exercises.id),
  rest_seconds = COALESCE(
    (SELECT l.rest_after_seconds FROM migration_latest_link l WHERE l.exercise_id = exercises.id),
    (SELECT s.rest_seconds FROM migration_latest_link l JOIN sets s ON s.workout_exercise_id = l.link_id
      WHERE l.exercise_id = exercises.id AND s.deleted_at IS NULL AND s.is_warmup = 0 AND s.rest_seconds IS NOT NULL
      ORDER BY s.position LIMIT 1)
  ),
  position = (SELECT COUNT(*) FROM exercises other
    WHERE other.muscle_group = exercises.muscle_group AND other.deleted_at IS NULL
      AND (other.created_at < exercises.created_at OR (other.created_at = exercises.created_at AND other.id < exercises.id))),
  rev = (SELECT value FROM sync_rev WHERE id = 1)
WHERE deleted_at IS NULL;

DROP TABLE migration_latest_link;
