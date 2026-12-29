-- Each day's puzzle for Frame by Frame, Movie Grid and Higher or Lower, saved the first time anyone
-- opens it, so everyone gets the same one all day even as the movie catalog grows.
CREATE TABLE IF NOT EXISTS arcade_daily (
  game       TEXT NOT NULL,
  day        TEXT NOT NULL,              -- YYYY-MM-DD, US Eastern
  puzzle     JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (game, day)
);
ALTER TABLE arcade_daily ENABLE ROW LEVEL SECURITY;
-- No policies: only the server (service role) reads and writes it.
