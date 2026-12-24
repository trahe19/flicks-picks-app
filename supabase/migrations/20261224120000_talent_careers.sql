-- Career stat rankings: each person's whole filmography is loaded once from TMDB.
ALTER TABLE people ADD COLUMN IF NOT EXISTS career_checked_at TIMESTAMPTZ;
ALTER TABLE people ADD COLUMN IF NOT EXISTS career_movies INTEGER;
CREATE INDEX IF NOT EXISTS idx_people_career_todo ON people (popularity DESC) WHERE career_checked_at IS NULL;
