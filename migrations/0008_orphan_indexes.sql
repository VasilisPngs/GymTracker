CREATE INDEX exercise_sets_exercise ON exercise_sets (exercise_id, id);
CREATE INDEX program_exercises_program ON program_exercises (program_id, id);
CREATE INDEX program_exercises_exercise ON program_exercises (exercise_id, id);
CREATE INDEX workout_exercises_workout ON workout_exercises (workout_id, id);
CREATE INDEX workout_exercises_exercise ON workout_exercises (exercise_id, id);
CREATE INDEX workout_sets_item ON workout_sets (workout_exercise_id, id);
