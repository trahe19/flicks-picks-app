-- 1) Guild chat for the whole season (was awards night only). App-posted moments ("Tyler traded
--    for Dune", weekly recaps) are kind 'event'; they may have no author.
ALTER TABLE guild_messages ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'chat';
ALTER TABLE guild_messages DROP CONSTRAINT IF EXISTS guild_messages_kind_check;
ALTER TABLE guild_messages ADD CONSTRAINT guild_messages_kind_check CHECK (kind IN ('chat', 'event'));
ALTER TABLE guild_messages ALTER COLUMN user_id DROP NOT NULL;

-- 2) Each team's season points, saved once a week, for the Monday recap ("you gained 12 this week").
CREATE TABLE IF NOT EXISTS weekly_points (
  guild_id   UUID NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
  critic_id  UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  week_start DATE NOT NULL,
  points     NUMERIC NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (guild_id, critic_id, week_start)
);
ALTER TABLE weekly_points ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "weekly_points_member_select" ON weekly_points;
CREATE POLICY "weekly_points_member_select" ON weekly_points FOR SELECT USING (
  EXISTS (SELECT 1 FROM guild_critics gc WHERE gc.guild_id = weekly_points.guild_id AND gc.critic_id = auth.uid())
);

-- 3) TMDB's worldwide box office, kept apart from the domestic number scoring uses. Only fills
--    gaps in rankings and all-time lists; never counts toward guild points.
ALTER TABLE movie_stats ADD COLUMN IF NOT EXISTS world_box_office_usd BIGINT;

select 'guild chat, weekly points, world box office ok' as status;
