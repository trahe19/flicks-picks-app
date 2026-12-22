-- What kind of US theatrical release an upcoming movie has (from TMDB's US release dates):
-- wide, limited, or none (released abroad / streaming only). Upcoming lists show
-- wide releases and the better-known limited ones; null = not checked yet.
alter table public.movies add column if not exists us_release text check (us_release in ('wide', 'limited', 'none'));
