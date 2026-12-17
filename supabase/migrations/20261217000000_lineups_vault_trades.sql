-- ════════════════════════════════════════════════════════════════════════════
-- Season 2.0 — December 2026: monthly lineups, Vault Bucks, trades, Oscar playoffs
--
-- Rules (see /how-to-play and src/utils/scoring-rules.ts):
--   • Regular season = April–December releases, one matchup a month.
--   • Roster = regular-season months left + bench (default 3).
--   • A movie plays in its release month. Up to 3 of your movies from a month
--     START; starters score box office + profit + critics + audience over
--     their first 4 weeks (numbers frozen 7 days later for data lag).
--   • A movie locks at release and unlocks once its month is final.
--   • Playoffs (Jan–Mar): top 4; Globes + Oscar nominations, then Oscar night.
--     Only movies that started in their release month count.
-- ════════════════════════════════════════════════════════════════════════════

-- ── Guild settings ───────────────────────────────────────────────────────────
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS bench_size INTEGER NOT NULL DEFAULT 3
  CHECK (bench_size BETWEEN 0 AND 10);
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS max_starters_per_month INTEGER NOT NULL DEFAULT 3
  CHECK (max_starters_per_month BETWEEN 1 AND 5);

-- ── Lineup choice per rostered movie ─────────────────────────────────────────
-- NULL = automatic (most anticipated start). Frozen to TRUE/FALSE at release.
ALTER TABLE roster_movies ADD COLUMN IF NOT EXISTS is_starter BOOLEAN;

-- All roster changes (draft picks, lineups, Vault, trades) go through server
-- code that enforces the rules with the service role. Remove the old direct
-- insert policy so nobody can add movies to their roster through the API.
DROP POLICY IF EXISTS "roster_movies_insert" ON roster_movies;

-- A movie can be on only one roster per guild season (needed for Vault/trades).
CREATE OR REPLACE FUNCTION roster_movie_unique_in_guild() RETURNS TRIGGER AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM roster_movies rm
    JOIN rosters r  ON r.id = rm.roster_id
    JOIN rosters me ON me.id = NEW.roster_id
    WHERE rm.movie_id = NEW.movie_id
      AND r.guild_id = me.guild_id
      AND r.season_year = me.season_year
      AND rm.roster_id <> NEW.roster_id
  ) THEN
    RAISE EXCEPTION 'movie already on another roster in this guild';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_roster_movie_unique_in_guild ON roster_movies;
CREATE TRIGGER trg_roster_movie_unique_in_guild
  BEFORE INSERT OR UPDATE OF roster_id, movie_id ON roster_movies
  FOR EACH ROW EXECUTE FUNCTION roster_movie_unique_in_guild();

-- ── 28-day scoring window: stats frozen when a movie's window closes ─────────
CREATE TABLE IF NOT EXISTS movie_window_stats (
  movie_id          UUID        PRIMARY KEY REFERENCES movies(id) ON DELETE CASCADE,
  box_office_usd    BIGINT,
  budget_usd        BIGINT,
  rt_score          INTEGER,
  meta_score        INTEGER,
  imdb_rating       NUMERIC(3,1),
  audience_score    INTEGER,
  captured_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE movie_window_stats ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "movie_window_stats_select" ON movie_window_stats;
CREATE POLICY "movie_window_stats_select" ON movie_window_stats FOR SELECT USING (TRUE);

-- ── Vault: blind bids with Vault Bucks ───────────────────────────────────────
-- Every Vault add is a blind bid ($0+), settled weekly (Wednesday): highest bid
-- wins, ties go to the critic lower in the standings. Each critic gets
-- guilds.vault_budget Vault Bucks per season; spent = sum of won bids.
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS vault_budget INTEGER NOT NULL DEFAULT 100
  CHECK (vault_budget BETWEEN 0 AND 10000);

CREATE TABLE IF NOT EXISTS vault_bids (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  guild_id       UUID        NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
  season_year    INTEGER     NOT NULL,
  critic_id      UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  add_movie_id   UUID        NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  drop_movie_id  UUID        REFERENCES movies(id) ON DELETE CASCADE,
  amount         INTEGER     NOT NULL DEFAULT 0 CHECK (amount >= 0),
  status         TEXT        NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'won', 'lost', 'cancelled', 'invalid')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at   TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_vault_bids_pending
  ON vault_bids(guild_id, critic_id, add_movie_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_vault_bids_guild ON vault_bids(guild_id, season_year, status);
ALTER TABLE vault_bids ENABLE ROW LEVEL SECURITY;
-- Bids are blind: critics only see their own (results are shown via server code).
DROP POLICY IF EXISTS "vault_bids_select_own" ON vault_bids;
CREATE POLICY "vault_bids_select_own" ON vault_bids
  FOR SELECT TO authenticated USING (critic_id = auth.uid());

-- ── Awards (playoffs) ────────────────────────────────────────────────────────
-- Auto-filled from OMDB's awards line; admins can correct on /admin/awards
-- (manual = true rows are never overwritten by the sync).
CREATE TABLE IF NOT EXISTS movie_awards (
  movie_id           UUID        PRIMARY KEY REFERENCES movies(id) ON DELETE CASCADE,
  globe_wins         INTEGER     NOT NULL DEFAULT 0 CHECK (globe_wins >= 0),
  oscar_nominations  INTEGER     NOT NULL DEFAULT 0 CHECK (oscar_nominations >= 0),
  oscar_wins         INTEGER     NOT NULL DEFAULT 0 CHECK (oscar_wins >= 0),
  best_picture_win   BOOLEAN     NOT NULL DEFAULT FALSE,
  manual             BOOLEAN     NOT NULL DEFAULT FALSE,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE movie_awards ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "movie_awards_select" ON movie_awards;
CREATE POLICY "movie_awards_select" ON movie_awards FOR SELECT USING (TRUE);

-- ── Playoffs: top 4 after December ──────────────────────────────────────────
-- Semifinal "Globes & Noms" (1 v 4, 2 v 3), Final "Oscar Night". Small guilds
-- (fewer than 6 critics) send the top 2 straight to the final.
CREATE TABLE IF NOT EXISTS playoff_matchups (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  guild_id     UUID        NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
  season_year  INTEGER     NOT NULL,
  round        TEXT        NOT NULL CHECK (round IN ('semifinal', 'final')),
  slot         INTEGER     NOT NULL DEFAULT 1,
  critic_a_id  UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  critic_b_id  UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  seed_a       INTEGER     NOT NULL,
  seed_b       INTEGER     NOT NULL,
  score_a      NUMERIC(10,2),
  score_b      NUMERIC(10,2),
  winner_id    UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  is_final     BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (guild_id, season_year, round, slot)
);
ALTER TABLE playoff_matchups ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "playoff_matchups_select" ON playoff_matchups;
CREATE POLICY "playoff_matchups_select" ON playoff_matchups
  FOR SELECT TO authenticated USING (is_guild_member(guild_id));

-- ── Trades ───────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS trades (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  guild_id      UUID        NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
  season_year   INTEGER     NOT NULL,
  proposer_id   UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  recipient_id  UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status        TEXT        NOT NULL DEFAULT 'proposed'
                CHECK (status IN ('proposed', 'accepted', 'declined', 'cancelled', 'vetoed', 'completed', 'failed')),
  note          TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_at   TIMESTAMPTZ,
  resolved_at   TIMESTAMPTZ,
  fail_reason   TEXT
);
CREATE INDEX IF NOT EXISTS idx_trades_guild ON trades(guild_id, status);

CREATE TABLE IF NOT EXISTS trade_items (
  trade_id        UUID NOT NULL REFERENCES trades(id) ON DELETE CASCADE,
  movie_id        UUID NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  from_critic_id  UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  PRIMARY KEY (trade_id, movie_id)
);

ALTER TABLE trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE trade_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "trades_select_members" ON trades;
CREATE POLICY "trades_select_members" ON trades
  FOR SELECT TO authenticated USING (is_guild_member(guild_id));
DROP POLICY IF EXISTS "trade_items_select_members" ON trade_items;
CREATE POLICY "trade_items_select_members" ON trade_items
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM trades t WHERE t.id = trade_items.trade_id AND is_guild_member(t.guild_id)));
-- All trade / Vault writes happen in server code with the service role after
-- validating the acting user, so no INSERT/UPDATE policies are granted here.
