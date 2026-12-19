-- Arcade Monthly Challenge: a salary-cap lineup of each month's new releases.

CREATE TABLE IF NOT EXISTS challenge_pool (
  month       TEXT    NOT NULL CHECK (month ~ '^\d{4}-\d{2}$'),
  item_key    TEXT    NOT NULL,             -- movie:<id> | actor:<person id> | director:<person id>
  kind        TEXT    NOT NULL CHECK (kind IN ('movie', 'actor', 'director')),
  movie_id    UUID    REFERENCES movies(id) ON DELETE CASCADE,
  person_id   UUID    REFERENCES people(id) ON DELETE CASCADE,
  salary      INT     NOT NULL CHECK (salary > 0),
  popularity  NUMERIC NOT NULL DEFAULT 0,
  points      NUMERIC(8,2) NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (month, item_key)
);

CREATE TABLE IF NOT EXISTS challenge_entries (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  month        TEXT NOT NULL CHECK (month ~ '^\d{4}-\d{2}$'),
  user_id      UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  picks        JSONB NOT NULL,              -- [{ "slot": "movie1", "key": "movie:<id>" }, ...]
  salary_used  INT NOT NULL,
  points       NUMERIC(8,2) NOT NULL DEFAULT 0,
  rank         INT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (month, user_id)
);
CREATE INDEX IF NOT EXISTS challenge_entries_board ON challenge_entries (month, points DESC);

-- Everyone can see pools and leaderboards; only the server writes (service role).
ALTER TABLE challenge_pool ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "challenge_pool_select" ON challenge_pool;
CREATE POLICY "challenge_pool_select" ON challenge_pool FOR SELECT USING (TRUE);
ALTER TABLE challenge_entries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "challenge_entries_select" ON challenge_entries;
CREATE POLICY "challenge_entries_select" ON challenge_entries FOR SELECT USING (TRUE);
