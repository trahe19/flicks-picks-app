-- Allow an authenticated user to add themselves to guild_critics by joining
-- via a guild invite code. Invite code validity is enforced in the application
-- layer (joinGuildByInviteCode in guild.service.ts); RLS only enforces that
-- users can only insert themselves into active guilds.
CREATE POLICY "critics can join via invite code"
  ON guild_critics FOR INSERT
  TO authenticated
  WITH CHECK (
    critic_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM guilds
      WHERE id = guild_critics.guild_id
        AND is_active = true
    )
  );
