-- When a movie's release_date was confirmed as its US theatrical opening (TMDB release_dates).
-- The catalog sync never overwrites a confirmed date with TMDB's primary (often festival) date.
ALTER TABLE movies ADD COLUMN IF NOT EXISTS release_checked_at TIMESTAMPTZ;
