-- Allow an authenticated user to add themselves to guild_critics when a valid
-- pending invitation exists for their email address.
--
-- Uses auth.jwt() to read the current user's email rather than joining
-- auth.users directly — authenticated users cannot read auth.users, which
-- would cause "permission denied to table users" on every guild_critics INSERT.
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

  -- Enable realtime for draft tables
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'drafts'
  ) then
    alter publication supabase_realtime add table public.drafts;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'draft_picks'
  ) then
    alter publication supabase_realtime add table public.draft_picks;
  end if;
end $$;