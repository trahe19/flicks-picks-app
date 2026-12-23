-- "Watched": movies you've seen but haven't rated (yet). Rated movies count as watched too.
-- Watched movies drop off your watchlist and never show up in "For you".
CREATE TABLE IF NOT EXISTS watched (
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  movie_id   UUID NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, movie_id)
);
CREATE INDEX IF NOT EXISTS watched_movie_idx ON watched (movie_id);

-- Reads are public like the watchlist (the app hides private profiles). Writes go through the server.
ALTER TABLE watched ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "watched_select" ON watched;
CREATE POLICY "watched_select" ON watched FOR SELECT USING (TRUE);
