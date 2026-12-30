-- Chat inside a live Arcade match (Quiz Duel, GOAT Draft showdown). Players and invitees can read it,
-- live; only the server writes (after checking the sender is in the match).
CREATE TABLE IF NOT EXISTS match_messages (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id   UUID NOT NULL REFERENCES arcade_matches(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  body       TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS match_messages_match_idx ON match_messages (match_id, created_at);
ALTER TABLE match_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "match_messages_players" ON match_messages;
CREATE POLICY "match_messages_players" ON match_messages FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM arcade_matches m
    WHERE m.id = match_messages.match_id
      AND (auth.uid() = m.host_id OR auth.uid() = m.guest_id OR auth.uid() = ANY (m.player_ids) OR auth.uid() = ANY (m.invited_ids))
  )
);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'match_messages') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE match_messages;
  END IF;
END $$;
