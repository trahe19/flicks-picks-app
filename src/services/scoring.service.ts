import { median } from "@/utils/schedule";
import { simGuildIds } from "@/services/clock.service";
/**
 * Scoring.
 *
 * Gameplay model: every month is a head-to-head matchup. Your score for a
 * month comes from your STARTERS that release that month (up to 3), scored on
 * their first 4 weeks in theaters (see src/utils/scoring-rules.ts). Awards
 * belong to the playoffs (playoff.service.ts).
 */
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json, MovieStatsRow, MovieWindowStatsRow } from "@/types/database";
import { effectiveStarters, DEFAULT_MAX_STARTERS, isReleased, isWindowClosed } from "@/utils/lineup";
import { clockFor } from "@/utils/clock";
import { fourWeekShare, fourWeekProgress, isRealSnapshot, daysSince } from "@/utils/sim-box-office";
import { moviePoints, parseRules } from "@/utils/scoring-rules";
import { loadRosterTalent, creditsInMonth, talentStarters } from "@/services/talent.service";
import { talentShare } from "@/utils/talent";
import { USE_MOCK } from "@/lib/flags";
import type {
  ScoringConfig,
  MovieScoreBreakdown,
  CriticScoreResult,
  MovieWithStats,
} from "@/types";

type StatLike = Pick<
  MovieStatsRow,
  "box_office_usd" | "budget_usd" | "rt_score" | "meta_score" | "imdb_rating"
>;

// ── Core scoring logic (rules in src/utils/scoring-rules.ts) ──────────────────

/** Regular-season points for a movie from its current stats (used for roster displays). */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function scoreMovie(movie: MovieWithStats, _config?: ScoringConfig): MovieScoreBreakdown {
  const p = moviePoints(movie.stats);
  return {
    movie_id: movie.id,
    title: movie.title,
    box_office_points: p.boxOffice,
    awards_points: p.bonus,
    ratings_points: p.reviews,
    total_points: p.total,
    bonuses: p.bonuses,
  };
}

export function scoreCritic(criticId: string, movies: MovieWithStats[], config?: ScoringConfig): CriticScoreResult {
  return summarize(criticId, movies.map((m) => scoreMovie(m, config)));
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
 * A critic's month score = the points of their STARTERS that released this
 * month (up to 3): box office + profit + critics + audience over each movie's
 * first 4 weeks in theaters. Awards are scored in the playoffs, not here.
 *
 * final=false → live/provisional scores (no winner yet).
 * final=true  → every window from this month has closed: lock scores and set
 *               the winner (tie → no winner).
 * Uses the service-role client; call only from server jobs/admin actions.
 */
export async function scoreMonth(
  seasonYear: number,
  month: number,
  opts: { final: boolean; guildId?: string } = { final: false }
): Promise<{ scored: number; failed: Array<{ matchupId: string; error: string }> }> {
  if (USE_MOCK) return { scored: 0, failed: [] };
  const admin = createAdminClient();

  let mq = admin.from("matchups").select("*").eq("season_year", seasonYear).eq("month", month).eq("is_final", false);
  if (opts.guildId) mq = mq.eq("guild_id", opts.guildId); // the simulator scores just its own guild
  const { data: fetched, error } = await mq;
  // Without a guildId (the nightly job), simulation guilds are skipped: they score when advanced.
  const sims = opts.guildId ? new Set<string>() : await simGuildIds(admin);
  const matchups = (fetched ?? []).filter((m) => !sims.has(m.guild_id));
  if (error) throw new Error(error.message);
  if (!matchups?.length) return { scored: 0, failed: [] };

  const guildIds = [...new Set(matchups.map((m) => m.guild_id))];
  const [{ data: guilds }, { data: rosters }] = await Promise.all([
    admin.from("guilds").select("id, max_starters_per_month, scoring_config, talent_enabled, actor_slots, director_slots, is_simulation, sim_date, auto_fill").in("id", guildIds),
    admin
      .from("rosters")
      .select("id, guild_id, critic_id, roster_movies(movie_id, is_starter, movies(id, title, release_date, popularity))")
      .in("guild_id", guildIds)
      .eq("season_year", seasonYear),
  ]);

  type RosterRaw = {
    id: string;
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

  // Talent: who's on each roster, their scoring credits, and this month's explicit slot picks.
  const rosterIds = rosterRows.map((r) => r.id);
  const [talentMap, { data: talentStartRows }] = await Promise.all([
    loadRosterTalent(admin, rosterIds),
    rosterIds.length
      ? admin.from("talent_starts").select("roster_id, role, person_id").in("roster_id", rosterIds).eq("month", month)
      : Promise.resolve({ data: [] as Array<{ roster_id: string; role: string; person_id: string }> }),
  ]);
  const talentMovieIds = [...talentMap.values()].flat().flatMap((t) => creditsInMonth(t, month, seasonYear).map((c) => c.movie_id));

  const movieIds = [...new Set([...rosterRows.flatMap((r) => r.roster_movies.map((rm) => rm.movie_id)), ...talentMovieIds])];
  const anySim = (guilds ?? []).some((g) => g.is_simulation);
  const [current, windowStats, genreRows] = await Promise.all([
    fetchCurrentStats(admin, movieIds),
    fetchWindowStats(admin, movieIds),
    anySim && movieIds.length ? admin.from("movies").select("id, genres").in("id", movieIds) : Promise.resolve({ data: [] as Array<{ id: string; genres: string[] | null }> }),
  ]);
  const genresOf = new Map(((genreRows.data ?? []) as Array<{ id: string; genres: string[] | null }>).map((r) => [r.id, r.genres ?? []]));

  let scored = 0;
  const failed: Array<{ matchupId: string; error: string }> = [];
  // Odd-sized guilds: one critic a month plays the Field (the median of the month's head-to-head scores).
  const fieldGames: Array<{ id: string; guildId: string; criticId: string; total: number }> = [];
  const fieldTotals = new Map<string, number[]>();

  for (const m of matchups) {
    try {
      const guild = guilds?.find((g) => g.id === m.guild_id);
      const maxStarters = guild?.max_starters_per_month ?? DEFAULT_MAX_STARTERS;
      const rules = parseRules(guild?.scoring_config);
      // A simulation only knows what had happened by its own date: unreleased movies score 0,
      // and 4-week numbers are frozen only once that window has closed on its calendar.
      const simNow = guild?.is_simulation ? clockFor(guild.sim_date) : null;
      const statsFor = (movieId: string, release: string | null) => {
        const frozen = windowStats.get(movieId);
        if (simNow) {
          if (!isReleased(release, simNow) || !release) return { stats: null, frozen: false };
          const closed = isWindowClosed(release, simNow);
          const real = frozen && isRealSnapshot(release, (frozen as MovieWindowStatsRow).captured_at) ? frozen : null;
          if (real && closed) return { stats: real, frozen: true };
          // No real day-28 number for a replayed season: estimate the first 4 weeks from the final
          // total, and how far into those weeks the practice calendar is (see utils/sim-box-office).
          const base = real ?? current.get(movieId) ?? frozen ?? null;
          if (!base) return { stats: null, frozen: false };
          const total = base.box_office_usd;
          const fourWeeks = total == null ? null : real ? total : Math.round(total * fourWeekShare(release, genresOf.get(movieId)));
          const box = fourWeeks == null ? null : closed ? fourWeeks : Math.round(fourWeeks * fourWeekProgress(daysSince(release, simNow)));
          return { stats: { ...base, box_office_usd: box }, frozen: closed };
        }
        return { stats: frozen ?? current.get(movieId) ?? null, frozen: !!frozen };
      };

      const results: CriticScoreResult[] = [];
      // (Playing the Field: the same critic on both sides, scored once.)
      for (const criticId of [...new Set([m.critic_a_id, m.critic_b_id])]) {
        const roster = rosterMap.get(rosterKey(m.guild_id, criticId));
        const rows = (roster?.roster_movies ?? []).filter((rm) => rm.movies);
        const lineup = rows.map((rm) => ({
          movie_id: rm.movie_id,
          release_date: rm.movies!.release_date,
          popularity: rm.movies!.popularity,
          is_starter: rm.is_starter,
        }));
        const starters = effectiveStarters(lineup, month, maxStarters, seasonYear, guild?.auto_fill ?? true);

        const breakdown: MovieScoreBreakdown[] = rows
          .filter((rm) => starters.has(rm.movie_id))
          .map((rm) => {
            const movie = rm.movies!;
            // First 4 weeks: frozen numbers once the window (plus data grace) closes, live numbers before that.
            const st = statsFor(movie.id, movie.release_date);
            const p = moviePoints(st.stats, st.frozen, rules);
            return {
              movie_id: movie.id,
              title: movie.title,
              box_office_points: p.boxOffice,
              ...(simNow ? { box_office_usd: st.stats?.box_office_usd ?? null } : {}),
              awards_points: p.bonus, // regular season: bonus points live in the awards column
              ratings_points: p.reviews,
              total_points: p.total,
              bonuses: p.bonuses,
              profit_pending: p.profitPending,
              box_office_missing: p.boxOfficeMissing,
            };
          });
        // Talent slots: a share of each qualifying movie's points (lead 50%, co-lead 30%, director 50%).
        if (roster && guild?.talent_enabled !== false) {
          const talent = talentMap.get(roster.id) ?? [];
          for (const role of ["actor", "director"] as const) {
            const slots = role === "actor" ? guild?.actor_slots ?? 1 : guild?.director_slots ?? 1;
            if (slots <= 0) continue;
            const explicit = (talentStartRows ?? []).filter((r) => r.roster_id === roster.id && r.role === role).map((r) => r.person_id);
            for (const t of talentStarters(talent, explicit, month, role, slots, seasonYear, guild?.auto_fill ?? true)) {
              for (const c of creditsInMonth(t, month, seasonYear)) {
                const st = statsFor(c.movie_id, c.release_date);
                const p = moviePoints(st.stats, st.frozen, rules);
                const share = talentShare(role, c.billing);
                breakdown.push({
                  movie_id: `${t.person_id}:${c.movie_id}`,
                  title: `${t.name} · ${c.title}`,
                  box_office_points: round2(p.boxOffice * share),
                  awards_points: round2(p.bonus * share),
                  ratings_points: round2(p.reviews * share),
                  total_points: round2(p.total * share),
                  bonuses: p.bonuses,
                  profit_pending: p.profitPending,
                  box_office_missing: p.boxOfficeMissing,
                  kind: "talent",
                  talent_role: role,
                  share,
                  person_name: t.name,
                  movie_title: c.title,
                  profile_url: t.profile_url,
                  billing: c.billing,
                });
              }
            }
          }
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

      if (m.is_bye) {
        // Against the Field: settled below, once every head-to-head in the guild has its score.
        fieldGames.push({ id: m.id, guildId: m.guild_id, criticId: results[0].critic_id, total: results[0].total_score });
      } else {
        for (const r of results) fieldTotals.set(m.guild_id, [...(fieldTotals.get(m.guild_id) ?? []), r.total_score]);
        if (opts.final) {
          const [a, b] = results;
          const winnerId = a.total_score === b.total_score ? null : a.total_score > b.total_score ? a.critic_id : b.critic_id;
          await admin.from("matchups").update({ winner_id: winnerId, is_final: true }).eq("id", m.id);
        }
      }
      scored++;
    } catch (e) {
      failed.push({ matchupId: m.id, error: e instanceof Error ? e.message : String(e) });
    }
  }
  if (opts.final) {
    for (const g of fieldGames) {
      const field = median(fieldTotals.get(g.guildId) ?? []);
      const winnerId = Math.abs(g.total - field) < 0.005 ? null : g.total > field ? g.criticId : FIELD_LOSS;
      // A loss to the Field is stored with no winner and shows as an L (see getSeasonStandings).
      await admin.from("matchups").update({ winner_id: winnerId === FIELD_LOSS ? null : winnerId, is_final: true }).eq("id", g.id);
    }
  }
  return { scored, failed };
}

const FIELD_LOSS = "field";

// ── Helpers ───────────────────────────────────────────────────────────────────

type Admin = ReturnType<typeof createAdminClient>;

async function fetchWindowStats(admin: Admin, movieIds: string[]): Promise<Map<string, StatLike>> {
  if (movieIds.length === 0) return new Map();
  const { data } = await admin.from("movie_window_stats").select("*").in("movie_id", movieIds);
  return new Map(
    ((data ?? []) as MovieWindowStatsRow[]).map((r) => [r.movie_id, r])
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
