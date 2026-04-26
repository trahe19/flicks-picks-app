import { createClient } from "@/lib/supabase/server";
import { DEFAULT_SCORING_CONFIG } from "@/types/database";
import type {
  ScoringConfig,
  MovieScoreBreakdown,
  CriticScoreResult,
  MovieWithStats,
  Guild,
} from "@/types";

// ── Core scoring logic ────────────────────────────────────────────────────────

export function scoreMovie(movie: MovieWithStats, config: ScoringConfig): MovieScoreBreakdown {
  const stats = movie.stats;

  const boxOfficePoints = stats?.box_office_usd
    ? (stats.box_office_usd / config.box_office_scale) * config.box_office_weight
    : 0;

  const awardsPoints =
    ((stats?.award_wins ?? 0) * config.award_points_per_win +
      (stats?.award_nominations ?? 0) * config.award_points_per_nom) *
    config.awards_weight;

  const avgRating = computeAverageRating(stats);
  const ratingsPoints = avgRating !== null ? avgRating * config.ratings_weight : 0;

  return {
    movie_id: movie.id,
    title: movie.title,
    box_office_points: round2(boxOfficePoints),
    awards_points: round2(awardsPoints),
    ratings_points: round2(ratingsPoints),
    total_points: round2(boxOfficePoints + awardsPoints + ratingsPoints),
  };
}

export function scoreCritic(
  criticId: string,
  movies: MovieWithStats[],
  config: ScoringConfig
): CriticScoreResult {
  const breakdown = movies.map((m) => scoreMovie(m, config));
  return {
    critic_id: criticId,
    total_score: round2(breakdown.reduce((sum, b) => sum + b.total_points, 0)),
    box_office_score: round2(breakdown.reduce((sum, b) => sum + b.box_office_points, 0)),
    awards_score: round2(breakdown.reduce((sum, b) => sum + b.awards_points, 0)),
    ratings_score: round2(breakdown.reduce((sum, b) => sum + b.ratings_points, 0)),
    breakdown,
  };
}

// ── Persist scores to Supabase ────────────────────────────────────────────────

export async function calculateAndSaveMatchupScores(
  matchupId: string,
  guild: Guild
): Promise<void> {
  if (process.env.NEXT_PUBLIC_USE_MOCK_DATA === "true") return;

  const supabase = await createClient();
  const config: ScoringConfig = { ...DEFAULT_SCORING_CONFIG, ...guild.scoring_config };

  const { data: matchup } = await supabase
    .from("matchups")
    .select("critic_a_id, critic_b_id, season_year")
    .eq("id", matchupId)
    .single();

  if (!matchup) return;

  for (const criticId of [matchup.critic_a_id, matchup.critic_b_id]) {
    const { data: roster } = await supabase
      .from("rosters")
      .select("id")
      .eq("guild_id", guild.id)
      .eq("critic_id", criticId)
      .eq("season_year", matchup.season_year)
      .single();

    if (!roster) continue;

    const { data: rosterMovies } = await supabase
      .from("roster_movies")
      .select("movie_id, movies(*, movie_stats(*))")
      .eq("roster_id", roster.id);

    const movies = (rosterMovies ?? []).map((rm) => rm.movies as MovieWithStats).filter(Boolean);
    const result = scoreCritic(criticId, movies, config);

    await supabase.from("matchup_scores").upsert({
      matchup_id: matchupId,
      critic_id: criticId,
      total_score: result.total_score,
      box_office_score: result.box_office_score,
      awards_score: result.awards_score,
      ratings_score: result.ratings_score,
      breakdown: result.breakdown,
      calculated_at: new Date().toISOString(),
    });
  }

  // Determine winner
  const { data: scores } = await supabase
    .from("matchup_scores")
    .select("critic_id, total_score")
    .eq("matchup_id", matchupId);

  if (scores && scores.length === 2) {
    const [a, b] = scores;
    const winnerId = a.total_score >= b.total_score ? a.critic_id : b.critic_id;
    await supabase.from("matchups").update({ winner_id: winnerId }).eq("id", matchupId);
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function computeAverageRating(
  stats: MovieWithStats["stats"]
): number | null {
  if (!stats) return null;
  const scores: number[] = [];
  if (stats.rt_score !== null) scores.push(stats.rt_score / 10);    // normalize to 0–10
  if (stats.meta_score !== null) scores.push(stats.meta_score / 10);
  if (stats.imdb_rating !== null) scores.push(stats.imdb_rating);
  if (stats.audience_score !== null) scores.push(stats.audience_score / 10);
  if (scores.length === 0) return null;
  return scores.reduce((a, b) => a + b, 0) / scores.length;
}
