-- Clips: a moment from a movie's official YouTube video, set to a royalty-free song, shared to the Lobby.
ALTER TABLE lobby_posts DROP CONSTRAINT IF EXISTS lobby_posts_game_check;
ALTER TABLE lobby_posts ADD CONSTRAINT lobby_posts_game_check CHECK (game IN ('quiz_daily', 'goat_daily', 'monthly_practice', 'recast', 'clip'));
