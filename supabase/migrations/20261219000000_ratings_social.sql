-- Ratings (1.0–10.0, one decimal), follows, and site-wide averages.
-- A rating is for a movie, or for an actor's / director's work in a movie.

CREATE TABLE IF NOT EXISTS ratings (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  movie_id    UUID NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  role        TEXT NOT NULL CHECK (role IN ('movie', 'actor', 'director')),
  person_id   UUID REFERENCES people(id) ON DELETE CASCADE,
  score       NUMERIC(3,1) NOT NULL CHECK (score >= 1.0 AND score <= 10.0),
  review      TEXT CHECK (char_length(review) <= 500),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((role = 'movie') = (person_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS ratings_one_per_target
  ON ratings (user_id, movie_id, role, COALESCE(person_id, '00000000-0000-0000-0000-000000000000'::uuid));
CREATE INDEX IF NOT EXISTS ratings_movie_idx  ON ratings (movie_id, role);
CREATE INDEX IF NOT EXISTS ratings_person_idx ON ratings (person_id) WHERE person_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ratings_user_idx   ON ratings (user_id, created_at DESC);

ALTER TABLE ratings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ratings_select" ON ratings;
CREATE POLICY "ratings_select" ON ratings FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS "ratings_write_own" ON ratings;
CREATE POLICY "ratings_write_own" ON ratings FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS follows (
  follower_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  followee_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (follower_id, followee_id),
  CHECK (follower_id <> followee_id)
);
CREATE INDEX IF NOT EXISTS follows_followee_idx ON follows (followee_id);
ALTER TABLE follows ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "follows_select" ON follows;
CREATE POLICY "follows_select" ON follows FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS "follows_write_own" ON follows;
CREATE POLICY "follows_write_own" ON follows FOR ALL
  USING (auth.uid() = follower_id) WITH CHECK (auth.uid() = follower_id);

-- Site-wide averages (bots never count).
CREATE OR REPLACE VIEW movie_rating_stats AS
  SELECT r.movie_id, ROUND(AVG(r.score), 1) AS avg_score, COUNT(*)::int AS ratings
  FROM ratings r JOIN profiles p ON p.id = r.user_id AND NOT COALESCE(p.is_bot, FALSE)
  WHERE r.role = 'movie'
  GROUP BY r.movie_id;

CREATE OR REPLACE VIEW person_rating_stats AS
  SELECT r.person_id, r.role, ROUND(AVG(r.score), 1) AS avg_score, COUNT(*)::int AS ratings
  FROM ratings r JOIN profiles p ON p.id = r.user_id AND NOT COALESCE(p.is_bot, FALSE)
  WHERE r.person_id IS NOT NULL
  GROUP BY r.person_id, r.role;

CREATE OR REPLACE VIEW performance_rating_stats AS
  SELECT r.movie_id, r.person_id, r.role, ROUND(AVG(r.score), 1) AS avg_score, COUNT(*)::int AS ratings
  FROM ratings r JOIN profiles p ON p.id = r.user_id AND NOT COALESCE(p.is_bot, FALSE)
  WHERE r.person_id IS NOT NULL
  GROUP BY r.movie_id, r.person_id, r.role;

GRANT SELECT ON movie_rating_stats, person_rating_stats, performance_rating_stats TO anon, authenticated;
