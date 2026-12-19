-- Help / feedback widget submissions (bottom-right "Help" button).
-- Written only by the server (service role), so RLS is on with no policies:
-- nobody can read or write it from the browser.
CREATE TABLE IF NOT EXISTS feedback (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  kind        TEXT        NOT NULL DEFAULT 'other' CHECK (kind IN ('question', 'bug', 'idea', 'other')),
  message     TEXT        NOT NULL CHECK (char_length(message) BETWEEN 1 AND 2000),
  email       TEXT,
  page        TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_feedback_created ON feedback(created_at DESC);
ALTER TABLE feedback ENABLE ROW LEVEL SECURITY;
