-- The still picked to show with a rating post (a TMDB image URL). Empty for older ratings.
ALTER TABLE ratings ADD COLUMN IF NOT EXISTS still_url TEXT;
select 'still ok' as status;
