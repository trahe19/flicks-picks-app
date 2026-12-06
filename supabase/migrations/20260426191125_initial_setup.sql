-- ============================================================
-- Migration 001: Initial Schema
-- Flicks Picks — April 2026
-- ============================================================

-- ── Enums ─────────────────────────────────────────────────────────────────────

CREATE TYPE guild_critic_role   AS ENUM ('owner', 'admin', 'critic');
CREATE TYPE draft_status        AS ENUM ('pending', 'active', 'completed', 'cancelled');
CREATE TYPE draft_format        AS ENUM ('snake', 'auction', 'linear', 'custom');
CREATE TYPE invitation_status   AS ENUM ('pending', 'accepted', 'declined', 'expired');
CREATE TYPE draftable_type      AS ENUM ('movie', 'actor', 'director');

-- ── Profiles ──────────────────────────────────────────────────────────────────
-- Extends auth.users. Created automatically on first sign-in via trigger.

CREATE TABLE profiles (
  id              UUID         PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name    TEXT         NOT NULL,
  avatar_url      TEXT,
  bio             TEXT,
  favorite_genre  TEXT,
  guild_limit     INTEGER      NOT NULL DEFAULT 2,
  is_admin        BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ── Guilds ────────────────────────────────────────────────────────────────────

CREATE TABLE guilds (
  id              UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT         NOT NULL,
  description     TEXT,
  owner_id        UUID         NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  season_year     INTEGER      NOT NULL,
  draft_format    draft_format NOT NULL DEFAULT 'snake',
  max_roster_size INTEGER      NOT NULL DEFAULT 10,
  scoring_config  JSONB        NOT NULL DEFAULT '{
    "box_office_weight": 0.5,
    "awards_weight": 0.25,
    "ratings_weight": 0.25,
    "box_office_scale": 10000000,
    "award_points_per_win": 10,
    "award_points_per_nom": 2
  }'::jsonb,
  invite_code     TEXT         NOT NULL UNIQUE,
  is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_guilds_owner ON guilds(owner_id);
CREATE INDEX idx_guilds_season ON guilds(season_year);

-- ── Guild Critics (members) ───────────────────────────────────────────────────

CREATE TABLE guild_critics (
  guild_id    UUID               NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
  critic_id   UUID               NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role        guild_critic_role  NOT NULL DEFAULT 'critic',
  joined_at   TIMESTAMPTZ        NOT NULL DEFAULT NOW(),
  PRIMARY KEY (guild_id, critic_id)
);

CREATE INDEX idx_guild_critics_critic ON guild_critics(critic_id);

-- ── Movies ────────────────────────────────────────────────────────────────────

CREATE TABLE movies (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  title           TEXT        NOT NULL,
  release_year    INTEGER,
  release_date    DATE,
  tmdb_id         INTEGER     UNIQUE,
  imdb_id         TEXT        UNIQUE,
  poster_url      TEXT,
  backdrop_url    TEXT,
  trailer_url     TEXT,
  overview        TEXT,
  genres          TEXT[]      NOT NULL DEFAULT '{}',
  runtime_minutes INTEGER,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_movies_title ON movies USING GIN (to_tsvector('english', title));
CREATE INDEX idx_movies_release_year ON movies(release_year);

-- ── Movie Stats ───────────────────────────────────────────────────────────────

CREATE TABLE movie_stats (
  movie_id            UUID   PRIMARY KEY REFERENCES movies(id) ON DELETE CASCADE,
  box_office_usd      BIGINT,
  budget_usd          BIGINT,
  award_wins          INTEGER NOT NULL DEFAULT 0,
  award_nominations   INTEGER NOT NULL DEFAULT 0,
  rt_score            INTEGER CHECK (rt_score BETWEEN 0 AND 100),
  meta_score          INTEGER CHECK (meta_score BETWEEN 0 AND 100),
  imdb_rating         NUMERIC(3,1) CHECK (imdb_rating BETWEEN 0 AND 10),
  audience_score      INTEGER CHECK (audience_score BETWEEN 0 AND 100),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Drafts ────────────────────────────────────────────────────────────────────

CREATE TABLE drafts (
  id                      UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  guild_id                UUID           NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
  season_year             INTEGER        NOT NULL,
  format                  draft_format   NOT NULL DEFAULT 'snake',
  status                  draft_status   NOT NULL DEFAULT 'pending',
  scheduled_at            TIMESTAMPTZ,
  started_at              TIMESTAMPTZ,
  completed_at            TIMESTAMPTZ,
  draft_order             UUID[]         NOT NULL DEFAULT '{}',
  rounds                  INTEGER        NOT NULL DEFAULT 10,
  time_per_pick_seconds   INTEGER        NOT NULL DEFAULT 90,
  draftable_type          draftable_type NOT NULL DEFAULT 'movie',
  created_at              TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  UNIQUE (guild_id, season_year)
);

CREATE INDEX idx_drafts_guild ON drafts(guild_id);

-- ── Draft Picks ───────────────────────────────────────────────────────────────

CREATE TABLE draft_picks (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id    UUID        NOT NULL REFERENCES drafts(id) ON DELETE CASCADE,
  round       INTEGER     NOT NULL,
  pick_number INTEGER     NOT NULL,
  critic_id   UUID        NOT NULL REFERENCES profiles(id),
  movie_id    UUID        NOT NULL REFERENCES movies(id),
  picked_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (draft_id, pick_number),
  UNIQUE (draft_id, movie_id)
);

CREATE INDEX idx_draft_picks_draft ON draft_picks(draft_id);
CREATE INDEX idx_draft_picks_critic ON draft_picks(critic_id);

-- ── Rosters ───────────────────────────────────────────────────────────────────

CREATE TABLE rosters (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  guild_id    UUID        NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
  critic_id   UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  season_year INTEGER     NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (guild_id, critic_id, season_year)
);

CREATE INDEX idx_rosters_critic ON rosters(critic_id);

-- ── Roster Movies ─────────────────────────────────────────────────────────────

CREATE TABLE roster_movies (
  roster_id    UUID        NOT NULL REFERENCES rosters(id) ON DELETE CASCADE,
  movie_id     UUID        NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  acquired_via TEXT        NOT NULL DEFAULT 'draft' CHECK (acquired_via IN ('draft', 'waiver', 'trade')),
  added_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (roster_id, movie_id)
);

-- ── Matchups ──────────────────────────────────────────────────────────────────

CREATE TABLE matchups (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  guild_id      UUID        NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
  season_year   INTEGER     NOT NULL,
  month         INTEGER     NOT NULL CHECK (month BETWEEN 1 AND 12),
  critic_a_id   UUID        NOT NULL REFERENCES profiles(id),
  critic_b_id   UUID        NOT NULL REFERENCES profiles(id),
  winner_id     UUID        REFERENCES profiles(id),
  is_bye        BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (guild_id, season_year, month, critic_a_id, critic_b_id)
);

CREATE INDEX idx_matchups_guild_season ON matchups(guild_id, season_year);
CREATE INDEX idx_matchups_month ON matchups(month);

-- ── Matchup Scores ────────────────────────────────────────────────────────────

CREATE TABLE matchup_scores (
  matchup_id        UUID         NOT NULL REFERENCES matchups(id) ON DELETE CASCADE,
  critic_id         UUID         NOT NULL REFERENCES profiles(id),
  total_score       NUMERIC      NOT NULL DEFAULT 0,
  box_office_score  NUMERIC      NOT NULL DEFAULT 0,
  awards_score      NUMERIC      NOT NULL DEFAULT 0,
  ratings_score     NUMERIC      NOT NULL DEFAULT 0,
  breakdown         JSONB        NOT NULL DEFAULT '[]'::jsonb,
  calculated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  PRIMARY KEY (matchup_id, critic_id)
);

-- ── Invitations ───────────────────────────────────────────────────────────────

CREATE TABLE invitations (
  id              UUID               PRIMARY KEY DEFAULT gen_random_uuid(),
  guild_id        UUID               NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
  invited_email   TEXT               NOT NULL,
  invited_by      UUID               NOT NULL REFERENCES profiles(id),
  token           UUID               NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  status          invitation_status  NOT NULL DEFAULT 'pending',
  expires_at      TIMESTAMPTZ        NOT NULL,
  created_at      TIMESTAMPTZ        NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_invitations_token ON invitations(token);
CREATE INDEX idx_invitations_email ON invitations(invited_email);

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

-- Allows a guild's owner to add the first member (themselves) during guild
-- creation. is_guild_owner_or_admin() cannot cover this bootstrap case because
-- it queries guild_critics, which is empty at that moment.
CREATE POLICY "guild_critics_insert_as_guild_owner" ON guild_critics
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM guilds WHERE id = guild_id AND owner_id = auth.uid())
  );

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

-- ============================================================
-- Migration 003: Functions & Triggers
-- ============================================================

-- ── Auto-create profile on user sign-up ──────────────────────────────────────

CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(
      NEW.raw_user_meta_data->>'full_name',
      NEW.raw_user_meta_data->>'name',
      split_part(NEW.email, '@', 1)
    ),
    NEW.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO UPDATE
    SET
      display_name = COALESCE(EXCLUDED.display_name, profiles.display_name),
      avatar_url   = COALESCE(EXCLUDED.avatar_url,   profiles.avatar_url),
      updated_at   = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ── Auto-update updated_at ────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER guilds_updated_at
  BEFORE UPDATE ON guilds   FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER movies_updated_at
  BEFORE UPDATE ON movies   FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── Enforce guild member limit (free tier = 2) ────────────────────────────────

CREATE OR REPLACE FUNCTION enforce_guild_limit()
RETURNS TRIGGER AS $$
DECLARE
  current_count INTEGER;
  member_limit  INTEGER;
BEGIN
  SELECT COUNT(*) INTO current_count
  FROM guild_critics WHERE critic_id = NEW.critic_id;

  SELECT guild_limit INTO member_limit
  FROM profiles WHERE id = NEW.critic_id;

  IF current_count >= COALESCE(member_limit, 2) THEN
    RAISE EXCEPTION 'Guild limit reached. Upgrade to join more guilds.';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER check_guild_limit
  BEFORE INSERT ON guild_critics
  FOR EACH ROW EXECUTE FUNCTION enforce_guild_limit();

-- ── Auto-create roster on guild_critics insert ────────────────────────────────

CREATE OR REPLACE FUNCTION create_roster_for_new_critic()
RETURNS TRIGGER AS $$
DECLARE
  guild_season INTEGER;
BEGIN
  SELECT season_year INTO guild_season FROM guilds WHERE id = NEW.guild_id;
  INSERT INTO rosters (guild_id, critic_id, season_year)
  VALUES (NEW.guild_id, NEW.critic_id, guild_season)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_guild_critic_created
  AFTER INSERT ON guild_critics
  FOR EACH ROW EXECUTE FUNCTION create_roster_for_new_critic();

-- ── Expire stale invitations ──────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION expire_stale_invitations()
RETURNS VOID AS $$
  UPDATE invitations
  SET status = 'expired'
  WHERE status = 'pending' AND expires_at < NOW();
$$ LANGUAGE SQL SECURITY DEFINER;

-- Run via Supabase cron (pg_cron) or a daily Edge Function:
-- SELECT cron.schedule('expire-invitations', '0 0 * * *', 'SELECT expire_stale_invitations()');
