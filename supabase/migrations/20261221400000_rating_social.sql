-- Likes/dislikes and comments on ratings, and "friends only" private profiles.
-- Friends = two people who follow each other. A private profile's ratings are
-- visible only to the owner and their friends (site-wide averages still count them).

CREATE TABLE IF NOT EXISTS rating_reactions (
  rating_id  UUID NOT NULL REFERENCES ratings(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  value      SMALLINT NOT NULL CHECK (value IN (1, -1)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (rating_id, user_id)
);
ALTER TABLE rating_reactions ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS rating_comments (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rating_id  UUID NOT NULL REFERENCES ratings(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  body       TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS rating_comments_rating_idx ON rating_comments (rating_id, created_at);
ALTER TABLE rating_comments ENABLE ROW LEVEL SECURITY;
-- No policies on the two tables above: the server reads and writes them after checking access.

-- Raw ratings rows: yours, public profiles', and your friends'.
DROP POLICY IF EXISTS "ratings_select" ON ratings;
CREATE POLICY "ratings_select" ON ratings FOR SELECT USING (
  auth.uid() = user_id
  OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = ratings.user_id AND p.is_public IS NOT FALSE)
  OR (
    EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = auth.uid() AND f.followee_id = ratings.user_id)
    AND EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = ratings.user_id AND f.followee_id = auth.uid())
  )
);
