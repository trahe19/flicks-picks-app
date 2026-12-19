-- FlicksPicks crew (admin) movie ratings count 3x in the site-wide FlicksPicks score.
-- Same columns as before; `ratings` is still the plain count of people who rated.
CREATE OR REPLACE VIEW movie_rating_stats AS
  SELECT r.movie_id,
         ROUND(SUM(r.score * CASE WHEN p.is_admin THEN 3 ELSE 1 END)
               / SUM(CASE WHEN p.is_admin THEN 3 ELSE 1 END), 1) AS avg_score,
         COUNT(*)::int AS ratings
  FROM ratings r JOIN profiles p ON p.id = r.user_id AND NOT COALESCE(p.is_bot, FALSE)
  WHERE r.role = 'movie'
  GROUP BY r.movie_id;

GRANT SELECT ON movie_rating_stats TO anon, authenticated;
