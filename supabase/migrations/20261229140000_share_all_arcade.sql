-- Every Arcade game can be shared to the Lobby (and shows on the profile).
ALTER TABLE lobby_posts DROP CONSTRAINT IF EXISTS lobby_posts_game_check;
ALTER TABLE lobby_posts ADD CONSTRAINT lobby_posts_game_check CHECK (game IN (
  'quiz_daily', 'goat_daily', 'monthly_practice', 'recast', 'clip', 'edit', 'list',
  'frames_daily', 'grid_daily', 'hilo_daily', 'box_office', 'oscar_ballot'
));
