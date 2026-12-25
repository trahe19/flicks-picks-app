-- Template posts (tier lists, top 10s, overrated/underrated…) in the Lobby.
ALTER TABLE lobby_posts DROP CONSTRAINT IF EXISTS lobby_posts_game_check;
ALTER TABLE lobby_posts ADD CONSTRAINT lobby_posts_game_check CHECK (game IN ('quiz_daily', 'goat_daily', 'monthly_practice', 'recast', 'clip', 'edit', 'list'));
