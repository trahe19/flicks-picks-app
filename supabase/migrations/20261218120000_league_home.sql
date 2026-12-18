-- League home: team names, owner's note, league activity feed.
ALTER TABLE guild_critics ADD COLUMN IF NOT EXISTS team_name TEXT CHECK (char_length(team_name) <= 40);
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS owner_note TEXT CHECK (char_length(owner_note) <= 500);

CREATE TABLE IF NOT EXISTS guild_activity (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  guild_id    UUID        NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
  actor_id    UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  kind        TEXT        NOT NULL,
  message     TEXT        NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_guild_activity_guild ON guild_activity(guild_id, created_at DESC);
ALTER TABLE guild_activity ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "guild_activity_select" ON guild_activity;
CREATE POLICY "guild_activity_select" ON guild_activity
  FOR SELECT TO authenticated USING (is_guild_member(guild_id));
-- Writes happen in server code with the service role.
