-- Gameplay v2 (Tyler's brainstorm, Dec 2026).

-- Lineups: no auto-fill by default for new leagues (existing leagues keep it); Razzie switch.
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS auto_fill BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS razzie_enabled BOOLEAN NOT NULL DEFAULT TRUE;
UPDATE guilds SET auto_fill = TRUE WHERE created_at < NOW();

-- Roster churn + Post-Production: a pick that's done scoring is "banked" (kept for history and
-- playoffs, but no longer takes a roster spot); a delayed movie can sit in Post-Production.
ALTER TABLE roster_movies ADD COLUMN IF NOT EXISTS banked_at TIMESTAMPTZ;
ALTER TABLE roster_movies ADD COLUMN IF NOT EXISTS post_production BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE roster_people ADD COLUMN IF NOT EXISTS banked_at TIMESTAMPTZ;

-- Playoffs: three-way Oscar finals and the Razzie bracket.
ALTER TABLE playoff_matchups ALTER COLUMN critic_b_id DROP NOT NULL;
ALTER TABLE playoff_matchups ALTER COLUMN seed_b DROP NOT NULL;
ALTER TABLE playoff_matchups ADD COLUMN IF NOT EXISTS critic_c_id UUID REFERENCES profiles(id) ON DELETE CASCADE;
ALTER TABLE playoff_matchups ADD COLUMN IF NOT EXISTS seed_c INTEGER;
ALTER TABLE playoff_matchups ADD COLUMN IF NOT EXISTS score_c NUMERIC(10,2);
ALTER TABLE playoff_matchups DROP CONSTRAINT IF EXISTS playoff_matchups_round_check;
ALTER TABLE playoff_matchups ADD CONSTRAINT playoff_matchups_round_check CHECK (round IN ('semifinal', 'final', 'razzie'));

-- Awards, category by category (admin enters nominees and winners; no free feed has them).
CREATE TABLE IF NOT EXISTS award_results (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_year INTEGER NOT NULL,
  show        TEXT NOT NULL CHECK (show IN ('globes', 'oscars')),
  category    TEXT NOT NULL,
  tier        TEXT NOT NULL CHECK (tier IN ('major', 'craft', 'picture')),
  movie_id    UUID NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  person_id   UUID REFERENCES people(id) ON DELETE CASCADE,
  won         BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS award_results_movie_idx ON award_results (movie_id);
CREATE INDEX IF NOT EXISTS award_results_season_idx ON award_results (season_year, show);
ALTER TABLE award_results ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "award_results_select" ON award_results;
CREATE POLICY "award_results_select" ON award_results FOR SELECT USING (TRUE);

-- Trades: uneven trades, Vault Bucks, actors and directors.
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS trade_bucks BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE trades ADD COLUMN IF NOT EXISTS bucks_from_proposer INTEGER NOT NULL DEFAULT 0 CHECK (bucks_from_proposer >= 0);
ALTER TABLE trades ADD COLUMN IF NOT EXISTS bucks_from_recipient INTEGER NOT NULL DEFAULT 0 CHECK (bucks_from_recipient >= 0);
ALTER TABLE trade_items DROP CONSTRAINT IF EXISTS trade_items_pkey;
ALTER TABLE trade_items ALTER COLUMN movie_id DROP NOT NULL;
ALTER TABLE trade_items ADD COLUMN IF NOT EXISTS id UUID NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE trade_items ADD COLUMN IF NOT EXISTS person_id UUID REFERENCES people(id) ON DELETE CASCADE;
ALTER TABLE trade_items ADD COLUMN IF NOT EXISTS talent_role TEXT CHECK (talent_role IN ('actor', 'director'));
ALTER TABLE trade_items ADD COLUMN IF NOT EXISTS drop_on_accept BOOLEAN NOT NULL DEFAULT FALSE;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'trade_items_pkey') THEN
    ALTER TABLE trade_items ADD PRIMARY KEY (id);
  END IF;
END $$;

-- Vault: bid on actors and directors too.
ALTER TABLE vault_bids ALTER COLUMN add_movie_id DROP NOT NULL;
ALTER TABLE vault_bids ADD COLUMN IF NOT EXISTS add_person_id UUID REFERENCES people(id) ON DELETE CASCADE;
ALTER TABLE vault_bids ADD COLUMN IF NOT EXISTS add_role TEXT CHECK (add_role IN ('actor', 'director'));
ALTER TABLE vault_bids ADD COLUMN IF NOT EXISTS drop_person_id UUID REFERENCES people(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS uq_vault_bids_pending_person
  ON vault_bids(guild_id, critic_id, add_person_id) WHERE status = 'pending' AND add_person_id IS NOT NULL;
