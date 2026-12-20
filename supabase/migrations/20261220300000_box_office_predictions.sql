-- Arcade: predict opening weekends. Actuals are entered by admins (US Fri–Sun, incl. previews).
CREATE TABLE IF NOT EXISTS opening_weekends (
  movie_id    UUID PRIMARY KEY REFERENCES movies(id) ON DELETE CASCADE,
  actual_usd  BIGINT NOT NULL CHECK (actual_usd > 0),
  entered_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE opening_weekends ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "opening_weekends_select" ON opening_weekends;
CREATE POLICY "opening_weekends_select" ON opening_weekends FOR SELECT USING (TRUE);

CREATE TABLE IF NOT EXISTS box_office_predictions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  movie_id      UUID NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  predicted_usd BIGINT NOT NULL CHECK (predicted_usd > 0),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, movie_id)
);
CREATE INDEX IF NOT EXISTS box_office_predictions_movie_idx ON box_office_predictions (movie_id);
ALTER TABLE box_office_predictions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "box_office_predictions_own" ON box_office_predictions;
CREATE POLICY "box_office_predictions_own" ON box_office_predictions FOR SELECT USING (auth.uid() = user_id);
select 'predictions ok' as status;
