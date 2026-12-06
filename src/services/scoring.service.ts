import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_SCORING_CONFIG } from "@/types/database";
import type { Json } from "@/types/database";
import { USE_MOCK } from "@/lib/flags";
import type {
  ScoringConfig,
  MovieScoreBreakdown,
  CriticScoreResult,
  MovieWithStats,
  Guild,
} from "@/types";
import type { MovieStats } from "@/types/movie";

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

type ScoringClient = Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

type RosterMovieJoin = {
  movies: (MovieWithStats & { movie_stats?: MovieStats | MovieStats[] | null }) | null;
};

/** PostgREST returns the movie_stats join as `movie_stats` (object or 1-item array); scoring expects `stats`. */
function toMovieWithStats(row: RosterMovieJoin): MovieWithStats | null {
  if (!row.movies) return null;
  const { movie_stats, ...movie } = row.movies;
  const stats = Array.isArray(movie_stats) ? movie_stats[0] ?? null : movie_stats ?? null;
  return { ...movie, stats };
}

export async function calculateAndSaveMatchupScores(
  matchupId: string,
  guild: Guild,
  client?: ScoringClient
): Promise<void> {
  if (USE_MOCK) return;

  // matchup_scores writes are admin-only under RLS, so system jobs pass the service client.
  const supabase = client ?? (await createClient());
  const config: ScoringConfig = { ...DEFAULT_SCORING_CONFIG, ...guild.scoring_config };

  const { data: matchup } = await supabase
    .from("matchups")
    .select("critic_a_id, critic_b_id, season_year, is_bye")
    .eq("id", matchupId)
    .single();

  if (!matchup || matchup.is_bye) return;

  const totals: Array<{ criticId: string; total: number }> = [];

  for (const criticId of [matchup.critic_a_id, matchup.critic_b_id]) {
    const { data: roster } = await supabase
      .from("rosters")
      .select("id")
      .eq("guild_id", guild.id)
      .eq("critic_id", criticId)
      .eq("season_year", matchup.season_year)
      .maybeSingle();

    let movies: MovieWithStats[] = [];
    if (roster) {
      const { data: rosterMovies } = await supabase
        .from("roster_movies")
        .select("movie_id, movies(*, movie_stats(*))")
        .eq("roster_id", roster.id);
      movies = ((rosterMovies ?? []) as unknown as RosterMovieJoin[])
        .map(toMovieWithStats)
        .filter((m): m is MovieWithStats => m !== null);
    }

    const result = scoreCritic(criticId, movies, config);
    totals.push({ criticId, total: result.total_score });

    const { error } = await supabase.from("matchup_scores").upsert({
      matchup_id: matchupId,
      critic_id: criticId,
      total_score: result.total_score,
      box_office_score: result.box_office_score,
      awards_score: result.awards_score,
      ratings_score: result.ratings_score,
      breakdown: result.breakdown as unknown as Json,
      calculated_at: new Date().toISOString(),
    });
    if (error) throw new Error(`Saving score failed: ${error.message}`);
  }

  // Determine winner (ties go to critic A)
  const [a, b] = totals;
  const winnerId = a.total >= b.total ? a.criticId : b.criticId;
  await supabase.from("matchups").update({ winner_id: winnerId }).eq("id", matchupId);
}

/**
 * Scores every non-bye matchup for one season month across all guilds.
 * Intended for the monthly cron job; uses the service-role client.
 */
export async function scoreMonth(
  seasonYear: number,
  month: number
): Promise<{ scored: number; failed: Array<{ matchupId: string; error: string }> }> {
  if (USE_MOCK) return { scored: 0, failed: [] };
  const admin = createAdminClient();

  const { data: matchups, error } = await admin
    .from("matchups")
    .select("id, guild_id")
    .eq("season_year", seasonYear)
    .eq("month", month)
    .eq("is_bye", false);
  if (error) throw new Error(error.message);

  const guildCache = new Map<string, Guild | null>();
  let scored = 0;
  const failed: Array<{ matchupId: string; error: string }> = [];

  for (const m of matchups ?? []) {
    try {
      if (!guildCache.has(m.guild_id)) {
        const { data: g } = await admin.from("guilds").select("*").eq("id", m.guild_id).single();
        guildCache.set(m.guild_id, (g as Guild) ?? null);
      }
      const guild = guildCache.get(m.guild_id);
      if (!guild) throw new Error("Guild not found");
      await calculateAndSaveMatchupScores(m.id, guild, admin);
      scored++;
    } catch (e) {
      failed.push({ matchupId: m.id, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return { scored, failed };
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
