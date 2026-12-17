-- ════════════════════════════════════════════════════════════════════════════
-- Monthly lineups, Vault (free agency + waivers) and trades — December 2026
--
-- Rules (see /how-to-play):
--   • Roster = months left in the season + bench (default 3).
--   • A movie counts for the month it releases. Up to 3 of your movies that
--     release in a month can START and score; the rest ride the bench.
--   • A movie's box office + reviews score over its first 28 days in theaters
--     and count toward its release month. Awards count in the month they're won.
--   • A movie locks at release (no lineup change, drop or trade) and unlocks
--     once its month is final.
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
  rt_score          INTEGER,
  meta_score        INTEGER,
  imdb_rating       NUMERIC(3,1),
  audience_score    INTEGER,
  captured_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE movie_window_stats ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "movie_window_stats_select" ON movie_window_stats;
CREATE POLICY "movie_window_stats_select" ON movie_window_stats FOR SELECT USING (TRUE);

-- ── Vault: recently dropped movies + waiver claims ───────────────────────────
-- A dropped movie sits on waivers (claim-only) until the next weekly run.
CREATE TABLE IF NOT EXISTS guild_waivers (
  guild_id     UUID        NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
  season_year  INTEGER     NOT NULL,
  movie_id     UUID        NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  dropped_by   UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  dropped_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (guild_id, season_year, movie_id)
);
ALTER TABLE guild_waivers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "guild_waivers_select" ON guild_waivers;
CREATE POLICY "guild_waivers_select" ON guild_waivers
  FOR SELECT TO authenticated USING (is_guild_member(guild_id));

CREATE TABLE IF NOT EXISTS waiver_claims (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  guild_id       UUID        NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
  season_year    INTEGER     NOT NULL,
  critic_id      UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  add_movie_id   UUID        NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  drop_movie_id  UUID        REFERENCES movies(id) ON DELETE CASCADE,
  status         TEXT        NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'won', 'lost', 'cancelled', 'invalid')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at   TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_waiver_claims_pending
  ON waiver_claims(guild_id, critic_id, add_movie_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_waiver_claims_pending ON waiver_claims(guild_id, status);
ALTER TABLE waiver_claims ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "waiver_claims_select_own" ON waiver_claims;
CREATE POLICY "waiver_claims_select_own" ON waiver_claims
  FOR SELECT TO authenticated USING (critic_id = auth.uid());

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
-- All trade / waiver writes happen in server code with the service role after
-- validating the acting user, so no INSERT/UPDATE policies are granted here.
