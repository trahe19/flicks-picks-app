/**
 * Scoring.
 *
 * Gameplay model: every month is a head-to-head matchup. A critic's score for
 * the month is what their roster EARNED during that month:
 *   - box office gained this month   (box_office_weight per box_office_scale $)
 *   - awards won / nominations gained this month
 *   - reviews that landed this month (a movie's ratings count once, in the
 *     month its scores first appear — usually its release month)
 *
 * Implementation: points(stats at end of month) − points(stats at start of
 * month), using the monthly snapshots captured by the daily job.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_SCORING_CONFIG } from "@/types/database";
import type { Json, MovieStatsRow, MovieStatsSnapshotRow } from "@/types/database";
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
 * final=false → live/provisional scores (no winner yet).
 * final=true  → month is over: lock scores, set winner (tie → no winner).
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
    admin.from("guilds").select("id, scoring_config").in("id", guildIds),
    admin
      .from("rosters")
      .select("guild_id, critic_id, roster_movies(movie_id, movies(id, title, release_date))")
      .in("guild_id", guildIds)
      .eq("season_year", seasonYear),
  ]);

  type RosterRaw = {
    guild_id: string;
    critic_id: string;
    roster_movies: Array<{ movie_id: string; movies: { id: string; title: string; release_date: string | null } | null }>;
  };
  const rosterRows = (rosters ?? []) as unknown as RosterRaw[];
  const rosterKey = (g: string, c: string) => `${g}:${c}`;
  const rosterMap = new Map(rosterRows.map((r) => [rosterKey(r.guild_id, r.critic_id), r]));

  const movieIds = [...new Set(rosterRows.flatMap((r) => r.roster_movies.map((rm) => rm.movie_id)))];
  const [startSnaps, endSnaps, current] = await Promise.all([
    fetchSnapshots(admin, periodStart, movieIds),
    opts.final ? fetchSnapshots(admin, nextStart, movieIds) : Promise.resolve(new Map<string, StatLike>()),
    fetchCurrentStats(admin, movieIds),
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

      const results: CriticScoreResult[] = [];
      for (const criticId of [m.critic_a_id, m.critic_b_id]) {
        const roster = rosterMap.get(rosterKey(m.guild_id, criticId));
        const breakdown = (roster?.roster_movies ?? [])
          .filter((rm) => rm.movies)
          .map((rm) => {
            const movie = rm.movies!;
            const end = (opts.final ? endSnaps.get(movie.id) : undefined) ?? current.get(movie.id) ?? null;
            let start = startSnaps.get(movie.id) ?? null;
            if (!start) {
              // No starting line captured: unreleased-at-month-start movies start
              // from zero; anything older earns nothing we can't account for.
              const releasedBefore = movie.release_date !== null && movie.release_date < periodStart;
              start = releasedBefore ? end : ZERO_STATS;
            }
            return scoreMovieDelta(movie, start, end, config);
          });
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
