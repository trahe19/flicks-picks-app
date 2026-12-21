-- User lists, Oscar ballots (Arcade) and guild chat (awards night).
CREATE TABLE IF NOT EXISTS user_lists (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title       TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 100),
  description TEXT CHECK (description IS NULL OR char_length(description) <= 500),
  is_public   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS user_lists_user_idx ON user_lists (user_id);
CREATE TABLE IF NOT EXISTS user_list_items (
  list_id   UUID NOT NULL REFERENCES user_lists(id) ON DELETE CASCADE,
  movie_id  UUID NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  position  INTEGER NOT NULL DEFAULT 0,
  note      TEXT CHECK (note IS NULL OR char_length(note) <= 280),
  added_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (list_id, movie_id)
);
ALTER TABLE user_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_list_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "user_lists_select" ON user_lists;
CREATE POLICY "user_lists_select" ON user_lists FOR SELECT USING (is_public OR auth.uid() = user_id);
DROP POLICY IF EXISTS "user_list_items_select" ON user_list_items;
CREATE POLICY "user_list_items_select" ON user_list_items FOR SELECT USING (
  EXISTS (SELECT 1 FROM user_lists l WHERE l.id = list_id AND (l.is_public OR l.user_id = auth.uid()))
);

-- Oscar ballot: one pick per category per person per season (picked from award_results nominees).
CREATE TABLE IF NOT EXISTS oscar_ballots (
  user_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  season_year INTEGER NOT NULL,
  category    TEXT NOT NULL,
  result_id   UUID NOT NULL REFERENCES award_results(id) ON DELETE CASCADE,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, season_year, category)
);
ALTER TABLE oscar_ballots ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "oscar_ballots_own" ON oscar_ballots;
CREATE POLICY "oscar_ballots_own" ON oscar_ballots FOR SELECT USING (auth.uid() = user_id);

-- Guild chat (used on awards night).
CREATE TABLE IF NOT EXISTS guild_messages (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  guild_id   UUID NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  body       TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS guild_messages_guild_idx ON guild_messages (guild_id, created_at DESC);
ALTER TABLE guild_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "guild_messages_member_select" ON guild_messages;
CREATE POLICY "guild_messages_member_select" ON guild_messages FOR SELECT USING (
  EXISTS (SELECT 1 FROM guild_critics gc WHERE gc.guild_id = guild_messages.guild_id AND gc.critic_id = auth.uid())
);
select 'lists ballots chat ok' as status;
