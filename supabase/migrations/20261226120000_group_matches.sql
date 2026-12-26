-- Live Arcade matches for 2 to 4 players. The host invites up to three people, they join a lobby,
-- and the host presses Start. Seats live in player_ids (host first); final scores by seat in scores.
-- host_id / guest_id stay for older 1v1 matches (guest_id = first person invited).
ALTER TABLE arcade_matches ADD COLUMN IF NOT EXISTS player_ids   UUID[];
ALTER TABLE arcade_matches ADD COLUMN IF NOT EXISTS invited_ids  UUID[] NOT NULL DEFAULT '{}';
ALTER TABLE arcade_matches ADD COLUMN IF NOT EXISTS declined_ids UUID[] NOT NULL DEFAULT '{}';
ALTER TABLE arcade_matches ADD COLUMN IF NOT EXISTS scores       NUMERIC[];
ALTER TABLE arcade_matches ALTER COLUMN guest_id DROP NOT NULL;

CREATE INDEX IF NOT EXISTS arcade_matches_player_ids ON arcade_matches USING GIN (player_ids);
CREATE INDEX IF NOT EXISTS arcade_matches_invited_ids ON arcade_matches USING GIN (invited_ids);

-- Everyone in the match (or invited to it) can read it, so live updates reach all screens.
DROP POLICY IF EXISTS "arcade_matches_players" ON arcade_matches;
CREATE POLICY "arcade_matches_players" ON arcade_matches FOR SELECT USING (
  auth.uid() = host_id
  OR auth.uid() = guest_id
  OR auth.uid() = ANY (player_ids)
  OR auth.uid() = ANY (invited_ids)
);
