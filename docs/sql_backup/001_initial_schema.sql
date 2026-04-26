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
