-- Studio drafts saved to your account so they follow you between phone and laptop.
-- One row per draft; the edit itself is in `data`. Voiceover recordings stay on the device.
create table if not exists public.studio_drafts (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  updated_at bigint not null,
  data jsonb not null,
  primary key (user_id, id)
);

create index if not exists studio_drafts_user_updated on public.studio_drafts (user_id, updated_at desc);

alter table public.studio_drafts enable row level security;

drop policy if exists "studio drafts: own select" on public.studio_drafts;
create policy "studio drafts: own select" on public.studio_drafts for select using (auth.uid() = user_id);
drop policy if exists "studio drafts: own insert" on public.studio_drafts;
create policy "studio drafts: own insert" on public.studio_drafts for insert with check (auth.uid() = user_id);
drop policy if exists "studio drafts: own update" on public.studio_drafts;
create policy "studio drafts: own update" on public.studio_drafts for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "studio drafts: own delete" on public.studio_drafts;
create policy "studio drafts: own delete" on public.studio_drafts for delete using (auth.uid() = user_id);
