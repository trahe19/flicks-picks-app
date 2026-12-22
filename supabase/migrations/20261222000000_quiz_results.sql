-- Daily Movie Quiz results join the Arcade stats (one row per person per day, best score).
ALTER TABLE arcade_results DROP CONSTRAINT IF EXISTS arcade_results_game_check;
ALTER TABLE arcade_results ADD CONSTRAINT arcade_results_game_check CHECK (game IN ('monthly_practice', 'goat_daily', 'quiz_daily'));
CREATE UNIQUE INDEX IF NOT EXISTS arcade_results_quiz_daily ON arcade_results (user_id, round_key) WHERE game = 'quiz_daily';
