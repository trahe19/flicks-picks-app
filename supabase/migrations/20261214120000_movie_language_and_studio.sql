-- Store each movie's original language so the draft pool can stay US/English-focused.
-- Filled in by the catalog sync (TMDB discover returns original_language);
-- existing rows get it on the next "Load / refresh catalog" run.
alter table public.movies add column if not exists original_language text;

create index if not exists movies_pool_idx
  on public.movies (release_date, popularity desc)
  where poster_url is not null;

-- Lead production studio (TMDB production_companies[0]), shown in the draft room player list.
-- Filled by the catalog sync's detail lookups.
alter table public.movies add column if not exists studio text;
