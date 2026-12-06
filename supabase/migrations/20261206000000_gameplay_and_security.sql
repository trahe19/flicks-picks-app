-- ════════════════════════════════════════════════════════════════════════════
-- Gameplay + security pass — December 2026
-- 1. Close the "join any guild" hole: joining by invite code now goes through
--    a SECURITY DEFINER function that validates the code.
-- 2. Movie catalog metadata (popularity) for draft-pool ordering.
-- 3. Monthly stat snapshots so each month's matchup scores only what a movie
--    earned THAT month (box office gained, awards won, reviews landed).
-- ════════════════════════════════════════════════════════════════════════════

-- ── 1. Invite-code joins ─────────────────────────────────────────────────────

-- The old policy let any signed-in user insert themselves into any active
-- guild without knowing its code. Drop it; joins go through the RPC below.
DROP POLICY IF EXISTS "critics can join via invite code" ON guild_critics;

CREATE OR REPLACE FUNCTION join_guild_by_code(p_code TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_guild_id UUID;
  v_uid      UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;

  SELECT id INTO v_guild_id
  FROM guilds
  WHERE upper(invite_code) = upper(trim(p_code)) AND is_active = TRUE;

  IF v_guild_id IS NULL THEN
    RAISE EXCEPTION 'Invalid invite code';
  END IF;

  IF EXISTS (SELECT 1 FROM guild_critics WHERE guild_id = v_guild_id AND critic_id = v_uid) THEN
    RAISE EXCEPTION 'You are already a member of this guild';
  END IF;

  IF EXISTS (
    SELECT 1 FROM drafts
    WHERE guild_id = v_guild_id AND status IN ('active', 'completed')
      AND season_year = (SELECT season_year FROM guilds WHERE id = v_guild_id)
  ) THEN
    RAISE EXCEPTION 'This guild has already drafted for the season';
  END IF;

  -- enforce_guild_limit trigger still applies to this insert
  INSERT INTO guild_critics (guild_id, critic_id, role)
  VALUES (v_guild_id, v_uid, 'critic');

  RETURN v_guild_id;
END;
$$;

REVOKE ALL ON FUNCTION join_guild_by_code(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION join_guild_by_code(TEXT) TO authenticated;

-- Members can leave a guild themselves (owners must delete instead)
DROP POLICY IF EXISTS "critics can leave guild" ON guild_critics;
CREATE POLICY "critics can leave guild" ON guild_critics
  FOR DELETE TO authenticated
  USING (critic_id = auth.uid() AND role <> 'owner');

-- ── 2. Movie catalog metadata ────────────────────────────────────────────────

ALTER TABLE movies ADD COLUMN IF NOT EXISTS popularity NUMERIC NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_movies_release_date ON movies(release_date);
CREATE INDEX IF NOT EXISTS idx_movies_popularity ON movies(popularity DESC);

-- ── 3. Monthly stat snapshots ────────────────────────────────────────────────

-- One row per movie per month, captured on (or soon after) the 1st.
-- Month score = points(next month's snapshot or live stats) − points(this snapshot).
CREATE TABLE IF NOT EXISTS movie_stats_snapshots (
  movie_id          UUID        NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  period_start      DATE        NOT NULL,
  box_office_usd    BIGINT,
  award_wins        INTEGER     NOT NULL DEFAULT 0,
  award_nominations INTEGER     NOT NULL DEFAULT 0,
  rt_score          INTEGER,
  meta_score        INTEGER,
  imdb_rating       NUMERIC(3,1),
  audience_score    INTEGER,
  captured_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (movie_id, period_start)
);

ALTER TABLE movie_stats_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "movie_stats_snapshots_select" ON movie_stats_snapshots;
CREATE POLICY "movie_stats_snapshots_select" ON movie_stats_snapshots
  FOR SELECT USING (TRUE);
-- Writes happen only from server jobs using the service role (bypasses RLS).

-- ── 4. Matchups: explicit "final" flag (ties have no winner) ─────────────────
ALTER TABLE matchups ADD COLUMN IF NOT EXISTS is_final BOOLEAN NOT NULL DEFAULT FALSE;

-- ── 5. Simpler scoring defaults ──────────────────────────────────────────────
-- 1 pt per $10M box office · reviews worth their average score out of 10 ·
-- ½ pt per award win. (Old defaults made reviews nearly worthless.)
ALTER TABLE guilds ALTER COLUMN scoring_config SET DEFAULT '{
  "box_office_weight": 1,
  "awards_weight": 1,
  "ratings_weight": 1,
  "box_office_scale": 10000000,
  "award_points_per_win": 0.5,
  "award_points_per_nom": 0
}'::jsonb;
UPDATE guilds SET scoring_config = '{
  "box_office_weight": 1,
  "awards_weight": 1,
  "ratings_weight": 1,
  "box_office_scale": 10000000,
  "award_points_per_win": 0.5,
  "award_points_per_nom": 0
}'::jsonb;
