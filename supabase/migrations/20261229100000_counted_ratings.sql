-- Ratings that count toward the site-wide averages (movie, person and performance scores).
-- Every rating still shows on its own (your profile, the Lobby); these just don't move the scores:
--   • bots (as before)
--   • accounts less than a day old (they count once the account is a day old)
--   • rapid-fire bursts: 15+ ratings by one person within a minute
--   • flat accounts: 10+ ratings, every one the same score
-- FlicksPicks crew (admin) movie ratings still count 3x.
CREATE OR REPLACE VIEW counted_ratings AS
  WITH r AS (
    SELECT r.id, r.user_id, r.movie_id, r.role, r.person_id, r.score, p.is_admin, p.created_at AS joined,
           COUNT(*) OVER (
             PARTITION BY r.user_id ORDER BY r.created_at
             RANGE BETWEEN INTERVAL '30 seconds' PRECEDING AND INTERVAL '30 seconds' FOLLOWING
           ) AS burst
    FROM ratings r
    JOIN profiles p ON p.id = r.user_id AND NOT COALESCE(p.is_bot, FALSE)
  ),
  u AS (
    SELECT user_id, COUNT(*) AS n, STDDEV_POP(score) AS spread FROM ratings GROUP BY user_id
  )
  SELECT r.id, r.user_id, r.movie_id, r.role, r.person_id, r.score, COALESCE(r.is_admin, FALSE) AS is_admin
  FROM r JOIN u USING (user_id)
  WHERE r.joined < NOW() - INTERVAL '1 day'
    AND r.burst < 15
    AND NOT (u.n >= 10 AND COALESCE(u.spread, 0) = 0);

-- Only the score views read it (it has user ids); nobody queries it directly.
REVOKE ALL ON counted_ratings FROM anon, authenticated;

CREATE OR REPLACE VIEW movie_rating_stats AS
  SELECT movie_id,
         ROUND(SUM(score * CASE WHEN is_admin THEN 3 ELSE 1 END)
               / SUM(CASE WHEN is_admin THEN 3 ELSE 1 END), 1) AS avg_score,
         COUNT(*)::int AS ratings
  FROM counted_ratings
  WHERE role = 'movie'
  GROUP BY movie_id;

CREATE OR REPLACE VIEW person_rating_stats AS
  SELECT person_id, role, ROUND(AVG(score), 1) AS avg_score, COUNT(*)::int AS ratings
  FROM counted_ratings
  WHERE person_id IS NOT NULL
  GROUP BY person_id, role;

CREATE OR REPLACE VIEW performance_rating_stats AS
  SELECT movie_id, person_id, role, ROUND(AVG(score), 1) AS avg_score, COUNT(*)::int AS ratings
  FROM counted_ratings
  WHERE person_id IS NOT NULL
  GROUP BY movie_id, person_id, role;

GRANT SELECT ON movie_rating_stats, person_rating_stats, performance_rating_stats TO anon, authenticated;

select 'counted ratings ok' as status;
