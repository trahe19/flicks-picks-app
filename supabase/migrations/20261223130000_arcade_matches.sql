-- Live 1v1 Arcade matches (Premium): Quiz Duel and GOAT Draft head-to-head.
-- One row per match; `state` holds the live game and every move bumps `version`.
-- Players watch their match row over Supabase Realtime; all writes go through the server.
CREATE TABLE IF NOT EXISTS arcade_matches (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game        TEXT NOT NULL CHECK (game IN ('quiz', 'goat')),
  host_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  guest_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'done', 'declined', 'cancelled', 'expired')),
  seed        TEXT NOT NULL,
  state       JSONB NOT NULL DEFAULT '{}'::jsonb,
  version     INTEGER NOT NULL DEFAULT 0,
  host_score  NUMERIC,
  guest_score NUMERIC,
  winner_id   UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (host_id <> guest_id)
);
CREATE INDEX IF NOT EXISTS arcade_matches_host ON arcade_matches (host_id, created_at DESC);
CREATE INDEX IF NOT EXISTS arcade_matches_guest ON arcade_matches (guest_id, created_at DESC);

ALTER TABLE arcade_matches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "arcade_matches_players" ON arcade_matches;
CREATE POLICY "arcade_matches_players" ON arcade_matches FOR SELECT USING (auth.uid() = host_id OR auth.uid() = guest_id);

-- Live updates to both players.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'arcade_matches') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE arcade_matches;
  END IF;
END $$;
