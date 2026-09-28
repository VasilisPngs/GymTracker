ALTER TABLE exercises ADD COLUMN type TEXT NOT NULL DEFAULT 'weight_reps';
ALTER TABLE sets ADD COLUMN duration_seconds INTEGER;
ALTER TABLE sets ADD COLUMN distance_m REAL;
ALTER TABLE program_exercises ADD COLUMN target_duration_seconds INTEGER;
ALTER TABLE program_exercises ADD COLUMN target_distance_m REAL;
