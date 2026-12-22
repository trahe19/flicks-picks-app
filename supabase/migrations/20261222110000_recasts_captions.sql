-- Captions on Lobby posts, and Recasts (swap a movie's actors, share it to gauge reactions).
ALTER TABLE lobby_posts ADD COLUMN IF NOT EXISTS caption TEXT CHECK (char_length(caption) <= 500);
ALTER TABLE lobby_posts ADD COLUMN IF NOT EXISTS data JSONB;
ALTER TABLE lobby_posts DROP CONSTRAINT IF EXISTS lobby_posts_game_check;
ALTER TABLE lobby_posts ADD CONSTRAINT lobby_posts_game_check CHECK (game IN ('quiz_daily', 'goat_daily', 'monthly_practice', 'recast'));
