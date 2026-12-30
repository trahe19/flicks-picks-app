-- Cinematic streak: one row per person per day (US Eastern) they open the app.
CREATE TABLE IF NOT EXISTS visit_days (
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  day        TEXT NOT NULL,              -- YYYY-MM-DD, US Eastern
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, day)
);
ALTER TABLE visit_days ENABLE ROW LEVEL SECURITY;
-- No policies: only the server reads and writes it.
