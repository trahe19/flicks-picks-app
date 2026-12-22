-- Soundtrack & score ratings (a fun add-on, kept out of movie averages) and a cached 30-second preview.
ALTER TABLE ratings DROP CONSTRAINT IF EXISTS ratings_role_check;
ALTER TABLE ratings ADD CONSTRAINT ratings_role_check CHECK (role IN ('movie', 'actor', 'director', 'soundtrack'));
ALTER TABLE ratings DROP CONSTRAINT IF EXISTS ratings_check;
ALTER TABLE ratings ADD CONSTRAINT ratings_person_matches_role CHECK ((role IN ('movie', 'soundtrack')) = (person_id IS NULL));

-- The movie's soundtrack album on Apple Music, looked up once and cached (misses too, with no preview).
CREATE TABLE IF NOT EXISTS movie_soundtracks (
  movie_id    UUID PRIMARY KEY REFERENCES movies(id) ON DELETE CASCADE,
  preview_url TEXT,
  track_name  TEXT,
  artist      TEXT,
  album_name  TEXT,
  album_url   TEXT,
  artwork_url TEXT,
  checked_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE movie_soundtracks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS movie_soundtracks_read ON movie_soundtracks;
CREATE POLICY movie_soundtracks_read ON movie_soundtracks FOR SELECT USING (true);
