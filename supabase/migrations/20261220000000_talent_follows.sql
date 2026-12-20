-- Follow actors and directors to see what they have coming up.
-- Keyed by TMDB person id so anyone with a /talent page can be followed,
-- including people who aren't in our catalog yet.
CREATE TABLE IF NOT EXISTS talent_follows (
  user_id         UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  tmdb_person_id  INTEGER     NOT NULL,
  name            TEXT        NOT NULL,
  profile_url     TEXT,
  role            TEXT        NOT NULL DEFAULT 'actor' CHECK (role IN ('actor', 'director')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, tmdb_person_id)
);

CREATE INDEX IF NOT EXISTS idx_talent_follows_person ON talent_follows(tmdb_person_id);

ALTER TABLE talent_follows ENABLE ROW LEVEL SECURITY;

-- Anyone can see who follows whom (like Letterboxd); you only change your own follows.
CREATE POLICY "talent_follows readable" ON talent_follows FOR SELECT USING (true);
CREATE POLICY "talent_follows insert own" ON talent_follows FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "talent_follows delete own" ON talent_follows FOR DELETE USING (auth.uid() = user_id);
