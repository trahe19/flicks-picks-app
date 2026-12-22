-- Each movie's FlicksPicks fantasy points (standard rules, latest stats), stored so
-- lists can rank and sort by it. Recomputed whenever stats refresh. Null = no stats yet.
alter table public.movies add column if not exists fantasy_points numeric;
create index if not exists movies_fantasy_points_idx on public.movies (release_year, fantasy_points desc nulls last);
