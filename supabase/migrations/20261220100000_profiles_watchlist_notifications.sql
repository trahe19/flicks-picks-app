-- Profiles: public/private switch, Top Four favorites, watchlist, and the in-site notification bell.

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS watchlist (
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  movie_id   UUID NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, movie_id)
);
CREATE INDEX IF NOT EXISTS watchlist_movie_idx ON watchlist (movie_id);

CREATE TABLE IF NOT EXISTS top_four (
  user_id  UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  slot     SMALLINT NOT NULL CHECK (slot BETWEEN 1 AND 4),
  movie_id UUID NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, slot)
);

CREATE TABLE IF NOT EXISTS notifications (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT,
  href       TEXT,
  dedupe_key TEXT,
  read_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS notifications_dedupe ON notifications (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, created_at DESC);

-- Reads are public for watchlists/Top Four (public profiles; the app hides private ones).
-- Notifications are yours alone. All writes go through the server.
ALTER TABLE watchlist ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "watchlist_select" ON watchlist;
CREATE POLICY "watchlist_select" ON watchlist FOR SELECT USING (TRUE);
ALTER TABLE top_four ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "top_four_select" ON top_four;
CREATE POLICY "top_four_select" ON top_four FOR SELECT USING (TRUE);
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "notifications_own" ON notifications;
CREATE POLICY "notifications_own" ON notifications FOR SELECT USING (auth.uid() = user_id);
