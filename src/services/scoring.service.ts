/**
 * Scoring.
 *
 * Gameplay model: every month is a head-to-head matchup. Your score for a
 * month comes from your STARTERS that release that month (up to 3): their box
 * office and reviews over their first 28 days in theaters. Awards won during
 * the month by any of your movies that STARTED in their release month are
 * added on top. Movies picked up after release join on the bench.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_SCORING_CONFIG } from "@/types/database";
import type { Json, MovieStatsRow, MovieStatsSnapshotRow, MovieWindowStatsRow } from "@/types/database";
import { effectiveStarters, DEFAULT_MAX_STARTERS } from "@/utils/lineup";
import { USE_MOCK } from "@/lib/flags";
import { periodStartFor, nextPeriodStartFor } from "@/utils/season";
import type {
  ScoringConfig,
  MovieScoreBreakdown,
  CriticScoreResult,
  MovieWithStats,
} from "@/types";

type StatLike = Pick<
  MovieStatsRow,
  "box_office_usd" | "award_wins" | "award_nominations" | "rt_score" | "meta_score" | "imdb_rating" | "audience_score"
>;

const ZERO_STATS: StatLike = {
  box_office_usd: null,
  award_wins: 0,
  award_nominations: 0,
  rt_score: null,
  meta_score: null,
  imdb_rating: null,
  audience_score: null,
};

interface ComponentPoints {
  box: number;
  awards: number;
  ratings: number;
}

// ── Core scoring logic ────────────────────────────────────────────────────────

function pointsFromStats(stats: StatLike | null, config: ScoringConfig): ComponentPoints {
  const s = stats ?? ZERO_STATS;
  const box = s.box_office_usd ? (Number(s.box_office_usd) / config.box_office_scale) * config.box_office_weight : 0;
  const awards =
    ((s.award_wins ?? 0) * config.award_points_per_win + (s.award_nominations ?? 0) * config.award_points_per_nom) *
    config.awards_weight;
  const avg = computeAverageRating(s);
  const ratings = avg !== null ? avg * config.ratings_weight : 0;
  return { box, awards, ratings };
}

/** Lifetime points for a movie (used for roster displays). */
export function scoreMovie(movie: MovieWithStats, config: ScoringConfig): MovieScoreBreakdown {
  const p = pointsFromStats(movie.stats, config);
  return {
    movie_id: movie.id,
    title: movie.title,
    box_office_points: round2(p.box),
    awards_points: round2(p.awards),
    ratings_points: round2(p.ratings),
    total_points: round2(p.box + p.awards + p.ratings),
  };
}

export function scoreCritic(criticId: string, movies: MovieWithStats[], config: ScoringConfig): CriticScoreResult {
  return summarize(criticId, movies.map((m) => scoreMovie(m, config)));
}

/** Points a movie earned between two stat readings (never negative per category). */
export function scoreMovieDelta(
  movie: { id: string; title: string },
  start: StatLike | null,
  end: StatLike | null,
  config: ScoringConfig
): MovieScoreBreakdown {
  const a = pointsFromStats(start, config);
  const b = pointsFromStats(end, config);
  const box = Math.max(0, b.box - a.box);
  const awards = Math.max(0, b.awards - a.awards);
  const ratings = Math.max(0, b.ratings - a.ratings);
  return {
    movie_id: movie.id,
    title: movie.title,
    box_office_points: round2(box),
    awards_points: round2(awards),
    ratings_points: round2(ratings),
    total_points: round2(box + awards + ratings),
  };
}

function summarize(criticId: string, breakdown: MovieScoreBreakdown[]): CriticScoreResult {
  return {
    critic_id: criticId,
    total_score: round2(breakdown.reduce((sum, b) => sum + b.total_points, 0)),
    box_office_score: round2(breakdown.reduce((sum, b) => sum + b.box_office_points, 0)),
    awards_score: round2(breakdown.reduce((sum, b) => sum + b.awards_points, 0)),
    ratings_score: round2(breakdown.reduce((sum, b) => sum + b.ratings_points, 0)),
    breakdown: breakdown.sort((x, y) => y.total_points - x.total_points),
  };
}

// ── Monthly job ───────────────────────────────────────────────────────────────

/**
 * Scores every matchup for one season month across all guilds.
 *
 * A critic's month score =
 *   • box office + reviews of their STARTERS that released this month,
 *     measured over each movie's first 28 days in theaters, plus
 *   • awards won during this month by their movies that started in their
 *     release month.
 *
 * final=false → live/provisional scores (no winner yet).
 * final=true  → every window from this month has closed: lock scores and set
 *               the winner (tie → no winner).
 * Uses the service-role client; call only from server jobs/admin actions.
 */
export async function scoreMonth(
  seasonYear: number,
  month: number,
  opts: { final: boolean } = { final: false }
): Promise<{ scored: number; failed: Array<{ matchupId: string; error: string }> }> {
  if (USE_MOCK) return { scored: 0, failed: [] };
  const admin = createAdminClient();
  const periodStart = periodStartFor(seasonYear, month);
  const nextStart = nextPeriodStartFor(seasonYear, month);
  const monthOver = new Date(`${nextStart}T00:00:00Z`) <= new Date();

  const { data: matchups, error } = await admin
    .from("matchups")
    .select("*")
    .eq("season_year", seasonYear)
    .eq("month", month)
    .eq("is_final", false);
  if (error) throw new Error(error.message);
  if (!matchups?.length) return { scored: 0, failed: [] };

  const guildIds = [...new Set(matchups.map((m) => m.guild_id))];
  const [{ data: guilds }, { data: rosters }] = await Promise.all([
    admin.from("guilds").select("id, scoring_config, max_starters_per_month").in("id", guildIds),
    admin
      .from("rosters")
      .select("guild_id, critic_id, roster_movies(movie_id, is_starter, movies(id, title, release_date, popularity))")
      .in("guild_id", guildIds)
      .eq("season_year", seasonYear),
  ]);

  type RosterRaw = {
    guild_id: string;
    critic_id: string;
    roster_movies: Array<{
      movie_id: string;
      is_starter: boolean | null;
      movies: { id: string; title: string; release_date: string | null; popularity: number | null } | null;
    }>;
  };
  const rosterRows = (rosters ?? []) as unknown as RosterRaw[];
  const rosterKey = (g: string, c: string) => `${g}:${c}`;
  const rosterMap = new Map(rosterRows.map((r) => [rosterKey(r.guild_id, r.critic_id), r]));

  const movieIds = [...new Set(rosterRows.flatMap((r) => r.roster_movies.map((rm) => rm.movie_id)))];
  const [startSnaps, endSnaps, current, windowStats] = await Promise.all([
    fetchSnapshots(admin, periodStart, movieIds),
    monthOver ? fetchSnapshots(admin, nextStart, movieIds) : Promise.resolve(new Map<string, StatLike>()),
    fetchCurrentStats(admin, movieIds),
    fetchWindowStats(admin, movieIds),
  ]);

  let scored = 0;
  const failed: Array<{ matchupId: string; error: string }> = [];

  for (const m of matchups) {
    try {
      if (m.is_bye) {
        if (opts.final) await admin.from("matchups").update({ is_final: true, winner_id: null }).eq("id", m.id);
        continue;
      }
      const guild = guilds?.find((g) => g.id === m.guild_id);
      const config: ScoringConfig = { ...DEFAULT_SCORING_CONFIG, ...(guild?.scoring_config ?? {}) };
      const maxStarters = guild?.max_starters_per_month ?? DEFAULT_MAX_STARTERS;

      const results: CriticScoreResult[] = [];
      for (const criticId of [m.critic_a_id, m.critic_b_id]) {
        const roster = rosterMap.get(rosterKey(m.guild_id, criticId));
        const rows = (roster?.roster_movies ?? []).filter((rm) => rm.movies);
        const lineup = rows.map((rm) => ({
          movie_id: rm.movie_id,
          release_date: rm.movies!.release_date,
          popularity: rm.movies!.popularity,
          is_starter: rm.is_starter,
        }));
        const starters = effectiveStarters(lineup, month, maxStarters);
        // Movies that started in their own release month (any month) — only these earn awards.
        const everStarted = new Set<string>();
        for (let mo = 1; mo <= 12; mo++) effectiveStarters(lineup, mo, maxStarters).forEach((id) => everStarted.add(id));

        const breakdown: MovieScoreBreakdown[] = [];
        for (const rm of rows) {
          const movie = rm.movies!;
          // Box office + reviews: starters from this month, first 28 days.
          let box = 0;
          let ratings = 0;
          if (starters.has(movie.id)) {
            const stats = windowStats.get(movie.id) ?? current.get(movie.id) ?? null;
            const p = pointsFromStats(stats, config);
            box = p.box;
            ratings = p.ratings;
          }
          // Awards: movies that started in their release month, counted in the month they're won.
          let awards = 0;
          if (everStarted.has(movie.id)) {
            const end = (monthOver ? endSnaps.get(movie.id) : undefined) ?? current.get(movie.id) ?? null;
            const start = startSnaps.get(movie.id) ?? (movie.release_date && movie.release_date < periodStart ? end : null);
            awards = Math.max(0, pointsFromStats(end, config).awards - pointsFromStats(start, config).awards);
          }

          if (!starters.has(movie.id) && awards === 0) continue;
          breakdown.push({
            movie_id: movie.id,
            title: movie.title,
            box_office_points: round2(box),
            awards_points: round2(awards),
            ratings_points: round2(ratings),
            total_points: round2(box + ratings + awards),
          });
        }
        results.push(summarize(criticId, breakdown));
      }

      for (const r of results) {
        const { error: upErr } = await admin.from("matchup_scores").upsert(
          {
            matchup_id: m.id,
            critic_id: r.critic_id,
            total_score: r.total_score,
            box_office_score: r.box_office_score,
            awards_score: r.awards_score,
            ratings_score: r.ratings_score,
            breakdown: r.breakdown as unknown as Json,
            calculated_at: new Date().toISOString(),
          },
          { onConflict: "matchup_id,critic_id" }
        );
        if (upErr) throw new Error(upErr.message);
      }

      if (opts.final) {
        const [a, b] = results;
        const winnerId = a.total_score === b.total_score ? null : a.total_score > b.total_score ? a.critic_id : b.critic_id;
        await admin.from("matchups").update({ winner_id: winnerId, is_final: true }).eq("id", m.id);
      }
      scored++;
    } catch (e) {
      failed.push({ matchupId: m.id, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return { scored, failed };
}

// ── Helpers ───────────────────────────────────────────────────────────────────

type Admin = ReturnType<typeof createAdminClient>;

async function fetchSnapshots(admin: Admin, periodStart: string, movieIds: string[]): Promise<Map<string, StatLike>> {
  if (movieIds.length === 0) return new Map();
  const { data } = await admin
    .from("movie_stats_snapshots")
    .select("*")
    .eq("period_start", periodStart)
    .in("movie_id", movieIds);
  return new Map(((data ?? []) as MovieStatsSnapshotRow[]).map((r) => [r.movie_id, r]));
}

async function fetchWindowStats(admin: Admin, movieIds: string[]): Promise<Map<string, StatLike>> {
  if (movieIds.length === 0) return new Map();
  const { data } = await admin.from("movie_window_stats").select("*").in("movie_id", movieIds);
  return new Map(
    ((data ?? []) as MovieWindowStatsRow[]).map((r) => [r.movie_id, { ...r, award_wins: 0, award_nominations: 0 }])
  );
}

async function fetchCurrentStats(admin: Admin, movieIds: string[]): Promise<Map<string, StatLike>> {
  if (movieIds.length === 0) return new Map();
  const { data } = await admin.from("movie_stats").select("*").in("movie_id", movieIds);
  return new Map(((data ?? []) as MovieStatsRow[]).map((r) => [r.movie_id, r]));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function computeAverageRating(stats: StatLike | null): number | null {
  if (!stats) return null;
  const scores: number[] = [];
  if (stats.rt_score !== null) scores.push(stats.rt_score / 10); // normalize to 0–10
  if (stats.meta_score !== null) scores.push(stats.meta_score / 10);
  if (stats.imdb_rating !== null) scores.push(Number(stats.imdb_rating));
  if (stats.audience_score !== null) scores.push(stats.audience_score / 10);
  if (scores.length === 0) return null;
  return scores.reduce((a, b) => a + b, 0) / scores.length;
}
