-- "Watched this year" on movie ratings: unticked means you saw it before this year,
-- so it stays out of Wrapped (catching up on old favorites won't flood your year).
alter table public.ratings add column if not exists watched_earlier boolean not null default false;
