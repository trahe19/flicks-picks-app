-- Usernames (sign in with a username + password), Studio edits as a Lobby post type, and storage
-- for voiceovers recorded or uploaded in the Studio.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS username TEXT;
DO $$ BEGIN
  ALTER TABLE profiles ADD CONSTRAINT profiles_username_format CHECK (username ~ '^[a-z0-9_]{3,20}$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_key ON profiles (username) WHERE username IS NOT NULL;

ALTER TABLE lobby_posts DROP CONSTRAINT IF EXISTS lobby_posts_game_check;
ALTER TABLE lobby_posts ADD CONSTRAINT lobby_posts_game_check CHECK (game IN ('quiz_daily', 'goat_daily', 'monthly_practice', 'recast', 'clip', 'edit'));

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('studio-audio', 'studio-audio', true, 10485760, ARRAY['audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/x-wav', 'audio/x-m4a', 'audio/aac'])
ON CONFLICT (id) DO NOTHING;
DROP POLICY IF EXISTS "studio audio: upload to own folder" ON storage.objects;
CREATE POLICY "studio audio: upload to own folder" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'studio-audio' AND (storage.foldername(name))[1] = auth.uid()::text);
