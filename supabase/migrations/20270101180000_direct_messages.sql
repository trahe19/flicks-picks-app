-- Direct messages: one-on-one (and small group) conversations between people, where you can talk and
-- send each other movies, posts, articles, profiles and lists. Members read their own threads; only the
-- server writes (after checking the sender is in the thread).
CREATE TABLE IF NOT EXISTS dm_threads (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dm_members (
  thread_id    UUID NOT NULL REFERENCES dm_threads(id) ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  last_read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- A conversation someone started with you, if you don't follow them, waits in Requests until you reply.
  accepted     BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (thread_id, user_id)
);
CREATE INDEX IF NOT EXISTS dm_members_user_idx ON dm_members (user_id);

CREATE TABLE IF NOT EXISTS dm_messages (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id  UUID NOT NULL REFERENCES dm_threads(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  body       TEXT CHECK (body IS NULL OR char_length(body) <= 2000),
  -- Something shared into the chat: { kind, path, title, image?, subtitle? }
  attachment JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (body IS NOT NULL OR attachment IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS dm_messages_thread_idx ON dm_messages (thread_id, created_at DESC);

ALTER TABLE dm_threads  ENABLE ROW LEVEL SECURITY;
ALTER TABLE dm_members  ENABLE ROW LEVEL SECURITY;
ALTER TABLE dm_messages ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_dm_member(t UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM dm_members WHERE thread_id = t AND user_id = auth.uid());
$$;

DROP POLICY IF EXISTS "dm_threads_members" ON dm_threads;
CREATE POLICY "dm_threads_members" ON dm_threads FOR SELECT USING (public.is_dm_member(id));
DROP POLICY IF EXISTS "dm_members_members" ON dm_members;
CREATE POLICY "dm_members_members" ON dm_members FOR SELECT USING (public.is_dm_member(thread_id));
DROP POLICY IF EXISTS "dm_messages_members" ON dm_messages;
CREATE POLICY "dm_messages_members" ON dm_messages FOR SELECT USING (public.is_dm_member(thread_id));

-- Blocking: a blocked person can't start or continue a conversation with you.
CREATE TABLE IF NOT EXISTS user_blocks (
  blocker_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (blocker_id, blocked_id)
);
ALTER TABLE user_blocks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "user_blocks_own" ON user_blocks;
CREATE POLICY "user_blocks_own" ON user_blocks FOR SELECT USING (auth.uid() = blocker_id);
