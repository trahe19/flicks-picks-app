-- Fix guild_critics bootstrap RLS gap.
--
-- is_guild_owner_or_admin() queries guild_critics to verify membership, so it
-- always returns false when adding the very first row (the owner themselves).
-- This policy covers that case by checking guilds.owner_id directly.
--
-- The initial_setup migration already contains this policy definition; this
-- migration drops and recreates it to keep the fix self-contained if initial
-- setup ever changes.

DROP POLICY IF EXISTS "guild_critics_insert_as_guild_owner" ON guild_critics;

CREATE POLICY "guild_critics_insert_as_guild_owner" ON guild_critics
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM guilds WHERE id = guild_id AND owner_id = auth.uid())
  );
