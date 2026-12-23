-- Studio library: clips you trimmed and songs/sounds you saved to reuse in other edits.
CREATE TABLE IF NOT EXISTS studio_saved (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('clip', 'sound')),
  data       JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS studio_saved_user ON studio_saved (user_id, created_at DESC);
ALTER TABLE studio_saved ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "studio_saved_own" ON studio_saved;
CREATE POLICY "studio_saved_own" ON studio_saved FOR SELECT USING (auth.uid() = user_id);
