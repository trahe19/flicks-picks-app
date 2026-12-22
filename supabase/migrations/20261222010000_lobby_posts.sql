-- Arcade results shared to the Lobby, with their own likes and comments.
CREATE TABLE IF NOT EXISTS lobby_posts (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  game       TEXT NOT NULL CHECK (game IN ('quiz_daily', 'goat_daily', 'monthly_practice')),
  round_key  TEXT NOT NULL,
  headline   TEXT NOT NULL CHECK (char_length(headline) <= 200),
  detail     TEXT CHECK (char_length(detail) <= 200),
  score      NUMERIC,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, game, round_key)
);
CREATE INDEX IF NOT EXISTS lobby_posts_recent ON lobby_posts (created_at DESC);
ALTER TABLE lobby_posts ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS post_reactions (
  post_id    UUID NOT NULL REFERENCES lobby_posts(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  value      SMALLINT NOT NULL CHECK (value IN (1, -1)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (post_id, user_id)
);
ALTER TABLE post_reactions ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS post_comments (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id    UUID NOT NULL REFERENCES lobby_posts(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  body       TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS post_comments_post_idx ON post_comments (post_id, created_at);
ALTER TABLE post_comments ENABLE ROW LEVEL SECURITY;
