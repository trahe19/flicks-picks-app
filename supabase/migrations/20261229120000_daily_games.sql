-- Frame by Frame, Movie Grid and Higher or Lower: daily results for profile stats and streaks.
ALTER TABLE arcade_results DROP CONSTRAINT IF EXISTS arcade_results_game_check;
ALTER TABLE arcade_results ADD CONSTRAINT arcade_results_game_check
  CHECK (game IN ('monthly_practice', 'goat_daily', 'quiz_daily', 'frames_daily', 'grid_daily', 'hilo_daily'));
