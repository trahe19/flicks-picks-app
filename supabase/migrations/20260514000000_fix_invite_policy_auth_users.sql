-- Fix "permission denied to table users" that fires on every guild_critics INSERT.
--
-- The original policy joined auth.users directly to verify email match.
-- Authenticated users cannot read auth.users, so PostgreSQL raised a permission
-- error even when a different permissive policy (e.g. insert_as_guild_owner)
-- would have allowed the row. This affected guild creation, not just invite
-- acceptance, because all INSERT policies are evaluated for every insert.
--
-- Fix: read the user's email from auth.jwt() instead of auth.users.

DROP POLICY IF EXISTS "critics can join via valid invitation" ON guild_critics;

CREATE POLICY "critics can join via valid invitation"
  ON guild_critics FOR INSERT
  TO authenticated
  WITH CHECK (
    critic_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM invitations i
      WHERE i.guild_id             = guild_critics.guild_id
        AND lower(i.invited_email) = lower(auth.jwt() ->> 'email')
        AND i.status               = 'pending'
        AND i.expires_at           > now()
    )
  );
