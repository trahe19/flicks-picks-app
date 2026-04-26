-- ============================================================
-- Migration 002: Row-Level Security Policies
-- ============================================================

-- Enable RLS on all tables
ALTER TABLE profiles       ENABLE ROW LEVEL SECURITY;
ALTER TABLE guilds          ENABLE ROW LEVEL SECURITY;
ALTER TABLE guild_critics   ENABLE ROW LEVEL SECURITY;
ALTER TABLE movies          ENABLE ROW LEVEL SECURITY;
ALTER TABLE movie_stats     ENABLE ROW LEVEL SECURITY;
ALTER TABLE drafts          ENABLE ROW LEVEL SECURITY;
ALTER TABLE draft_picks     ENABLE ROW LEVEL SECURITY;
ALTER TABLE rosters         ENABLE ROW LEVEL SECURITY;
ALTER TABLE roster_movies   ENABLE ROW LEVEL SECURITY;
ALTER TABLE matchups        ENABLE ROW LEVEL SECURITY;
ALTER TABLE matchup_scores  ENABLE ROW LEVEL SECURITY;
ALTER TABLE invitations     ENABLE ROW LEVEL SECURITY;

-- ── Helper function ───────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION is_guild_member(p_guild_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM guild_critics
    WHERE guild_id = p_guild_id AND critic_id = auth.uid()
  );
$$ LANGUAGE SQL SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION is_guild_owner_or_admin(p_guild_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM guild_critics
    WHERE guild_id = p_guild_id
      AND critic_id = auth.uid()
      AND role IN ('owner', 'admin')
  );
$$ LANGUAGE SQL SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION is_app_admin()
RETURNS BOOLEAN AS $$
  SELECT COALESCE(
    (SELECT is_admin FROM profiles WHERE id = auth.uid()),
    FALSE
  );
$$ LANGUAGE SQL SECURITY DEFINER STABLE;

-- ── Profiles ──────────────────────────────────────────────────────────────────
-- Anyone authenticated can read profiles (display names needed across app)
-- Users can only write their own profile; admins can write any

CREATE POLICY "profiles_select" ON profiles
  FOR SELECT TO authenticated USING (TRUE);

CREATE POLICY "profiles_insert" ON profiles
  FOR INSERT TO authenticated WITH CHECK (id = auth.uid());

CREATE POLICY "profiles_update" ON profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR is_app_admin())
  WITH CHECK (id = auth.uid() OR is_app_admin());

CREATE POLICY "profiles_delete" ON profiles
  FOR DELETE TO authenticated
  USING (id = auth.uid() OR is_app_admin());

-- ── Guilds ────────────────────────────────────────────────────────────────────

CREATE POLICY "guilds_select" ON guilds
  FOR SELECT TO authenticated USING (TRUE);

CREATE POLICY "guilds_insert" ON guilds
  FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());

CREATE POLICY "guilds_update" ON guilds
  FOR UPDATE TO authenticated
  USING (is_guild_owner_or_admin(id) OR is_app_admin());

CREATE POLICY "guilds_delete" ON guilds
  FOR DELETE TO authenticated
  USING (owner_id = auth.uid() OR is_app_admin());

-- ── Guild Critics ─────────────────────────────────────────────────────────────

CREATE POLICY "guild_critics_select" ON guild_critics
  FOR SELECT TO authenticated USING (TRUE);

CREATE POLICY "guild_critics_insert" ON guild_critics
  FOR INSERT TO authenticated
  WITH CHECK (is_guild_owner_or_admin(guild_id) OR is_app_admin());

CREATE POLICY "guild_critics_delete" ON guild_critics
  FOR DELETE TO authenticated
  USING (is_guild_owner_or_admin(guild_id) OR is_app_admin());

-- ── Movies ────────────────────────────────────────────────────────────────────
-- Public read; only admins can insert/update (movie catalog is managed)

CREATE POLICY "movies_select" ON movies
  FOR SELECT USING (TRUE);

CREATE POLICY "movies_insert" ON movies
  FOR INSERT TO authenticated WITH CHECK (is_app_admin());

CREATE POLICY "movies_update" ON movies
  FOR UPDATE TO authenticated USING (is_app_admin());

-- ── Movie Stats ───────────────────────────────────────────────────────────────

CREATE POLICY "movie_stats_select" ON movie_stats
  FOR SELECT USING (TRUE);

CREATE POLICY "movie_stats_upsert" ON movie_stats
  FOR INSERT TO authenticated WITH CHECK (is_app_admin());

CREATE POLICY "movie_stats_update" ON movie_stats
  FOR UPDATE TO authenticated USING (is_app_admin());

-- ── Drafts ────────────────────────────────────────────────────────────────────

CREATE POLICY "drafts_select" ON drafts
  FOR SELECT TO authenticated USING (is_guild_member(guild_id));

CREATE POLICY "drafts_insert" ON drafts
  FOR INSERT TO authenticated
  WITH CHECK (is_guild_owner_or_admin(guild_id));

CREATE POLICY "drafts_update" ON drafts
  FOR UPDATE TO authenticated
  USING (is_guild_owner_or_admin(guild_id));

-- ── Draft Picks ───────────────────────────────────────────────────────────────

CREATE POLICY "draft_picks_select" ON draft_picks
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM drafts d
      WHERE d.id = draft_picks.draft_id
        AND is_guild_member(d.guild_id)
    )
  );

CREATE POLICY "draft_picks_insert" ON draft_picks
  FOR INSERT TO authenticated
  WITH CHECK (critic_id = auth.uid());

-- ── Rosters ───────────────────────────────────────────────────────────────────

CREATE POLICY "rosters_select" ON rosters
  FOR SELECT TO authenticated USING (is_guild_member(guild_id));

CREATE POLICY "rosters_insert" ON rosters
  FOR INSERT TO authenticated
  WITH CHECK (critic_id = auth.uid());

-- ── Roster Movies ─────────────────────────────────────────────────────────────

CREATE POLICY "roster_movies_select" ON roster_movies
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM rosters r
      WHERE r.id = roster_movies.roster_id
        AND is_guild_member(r.guild_id)
    )
  );

CREATE POLICY "roster_movies_insert" ON roster_movies
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM rosters r
      WHERE r.id = roster_movies.roster_id AND r.critic_id = auth.uid()
    )
  );

-- ── Matchups ──────────────────────────────────────────────────────────────────

CREATE POLICY "matchups_select" ON matchups
  FOR SELECT TO authenticated USING (is_guild_member(guild_id));

CREATE POLICY "matchups_insert" ON matchups
  FOR INSERT TO authenticated
  WITH CHECK (is_guild_owner_or_admin(guild_id) OR is_app_admin());

CREATE POLICY "matchups_update" ON matchups
  FOR UPDATE TO authenticated
  USING (is_app_admin());

-- ── Matchup Scores ────────────────────────────────────────────────────────────

CREATE POLICY "matchup_scores_select" ON matchup_scores
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM matchups m
      WHERE m.id = matchup_scores.matchup_id AND is_guild_member(m.guild_id)
    )
  );

CREATE POLICY "matchup_scores_upsert" ON matchup_scores
  FOR INSERT TO authenticated WITH CHECK (is_app_admin());

CREATE POLICY "matchup_scores_update" ON matchup_scores
  FOR UPDATE TO authenticated USING (is_app_admin());

-- ── Invitations ───────────────────────────────────────────────────────────────

CREATE POLICY "invitations_select" ON invitations
  FOR SELECT TO authenticated
  USING (is_guild_owner_or_admin(guild_id) OR invited_by = auth.uid());

CREATE POLICY "invitations_insert" ON invitations
  FOR INSERT TO authenticated
  WITH CHECK (is_guild_owner_or_admin(guild_id));

CREATE POLICY "invitations_update" ON invitations
  FOR UPDATE TO authenticated
  USING (is_guild_owner_or_admin(guild_id) OR is_app_admin());
