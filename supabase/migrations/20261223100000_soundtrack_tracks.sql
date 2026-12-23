-- Pick the song: which soundtrack track plays with a posted soundtrack rating, and on your profile.
ALTER TABLE ratings ADD COLUMN IF NOT EXISTS track JSONB;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS theme_track JSONB;
