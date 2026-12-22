-- One row per finished Arcade round we keep stats on: Monthly Challenge practice
-- (Premium, unlimited) and the Daily GOAT Draft. Accuracy = score as a % of the best
-- possible. Server-only (RLS on, no policies).
CREATE TABLE IF NOT EXISTS arcade_results (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  game       TEXT NOT NULL CHECK (game IN ('monthly_practice', 'goat_daily')),
  round_key  TEXT NOT NULL,          -- the month (YYYY-MM) or the day (YYYY-MM-DD)
  score      NUMERIC NOT NULL,
  max_score  NUMERIC,
  accuracy   NUMERIC,
  picks      JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS arcade_results_user_idx ON arcade_results (user_id, game, created_at DESC);
-- One Daily GOAT result per person per day (best score kept).
CREATE UNIQUE INDEX IF NOT EXISTS arcade_results_goat_daily ON arcade_results (user_id, round_key) WHERE game = 'goat_daily';
ALTER TABLE arcade_results ENABLE ROW LEVEL SECURITY;
