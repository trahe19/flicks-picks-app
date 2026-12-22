-- Ratings you choose to post: existing ratings stay posted; new ones post only when you say so.
ALTER TABLE ratings ADD COLUMN IF NOT EXISTS in_feed BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE ratings ALTER COLUMN in_feed SET DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS ratings_feed_idx ON ratings (updated_at DESC) WHERE in_feed;

-- Music: autoplay soundtracks on movie pages and profiles (on by default), and your profile theme.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS autoplay_music BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS theme_movie_id UUID REFERENCES movies(id) ON DELETE SET NULL;
