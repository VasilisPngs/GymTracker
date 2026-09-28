DROP TABLE sets;
DROP TABLE workout_exercises;
DROP TABLE workouts;
DROP TABLE program_exercises;
DROP TABLE programs;

ALTER TABLE exercises DROP COLUMN secondary;
ALTER TABLE exercises DROP COLUMN type;

DELETE FROM exercise_sets WHERE deleted_at IS NOT NULL;
DELETE FROM exercises WHERE deleted_at IS NOT NULL;
