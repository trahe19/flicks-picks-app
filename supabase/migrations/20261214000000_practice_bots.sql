-- ════════════════════════════════════════════════════════════════════════════
-- Practice bots — fake critics that fill a guild and auto-draft, so a guild
-- owner can run a full draft + season without inviting real people.
-- Bots are real auth users (profiles FK requires it) with no password and an
-- unroutable email; they can never sign in. Created/removed by server code
-- using the service role.
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_bot BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS idx_profiles_is_bot ON profiles(is_bot) WHERE is_bot;

-- The fake critic created by hand for the first practice draft is a bot too
UPDATE profiles SET is_bot = TRUE WHERE id = '00000000-0000-4000-8000-00000000c1a0';
