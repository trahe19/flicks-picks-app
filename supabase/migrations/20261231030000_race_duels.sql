-- Live races for the quick dailies: Frame by Frame, Movie Grid and Higher or Lower join Quiz Duel
-- and GOAT Draft as live Arcade matches.
ALTER TABLE arcade_matches DROP CONSTRAINT IF EXISTS arcade_matches_game_check;
ALTER TABLE arcade_matches ADD CONSTRAINT arcade_matches_game_check CHECK (game IN ('quiz', 'goat', 'frames', 'grid', 'hilo'));
