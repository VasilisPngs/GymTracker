DROP INDEX program_exercises_program;
DROP INDEX sets_workout_exercise;
DROP INDEX workout_exercises_workout;
DROP INDEX workouts_performed_on;
UPDATE sync_rev SET value = value + 1 WHERE id = 1 AND EXISTS (SELECT 1 FROM exercises WHERE secondary LIKE '%.%');
UPDATE exercises SET secondary = substr(secondary, 1, instr(secondary, '.') - 1), rev = (SELECT value FROM sync_rev WHERE id = 1) WHERE secondary LIKE '%.%' AND secondary NOT LIKE '%,%';
