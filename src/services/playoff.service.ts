import { simGuildIds } from "@/services/clock.service";
/**
 * Playoffs — awards season (January–March).
 *
 *  • When every regular-season matchup (April–December) is final, the top 4
 *    by record (wins, then fewest losses, then total points) make the playoffs.
 *    Guilds with fewer than 6 critics send the top 2 straight to the final.
 *  • Semifinal "Globes & Noms" (1 v 4, 2 v 3): Golden Globe wins ×3 + Oscar
 *    nominations ×2.
 *  • Final "Oscar Night": Oscar wins ×5 + Best Picture +15.
 *  • Only movies that STARTED in their release month count. Ties → higher seed.
 * SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { effectiveStarters, DEFAULT_MAX_STARTERS, todayUtc } from "@/utils/lineup";
import { seasonMonths } from "@/utils/season";
import { semifinalPoints, finalPoints, type AwardCounts } from "@/utils/scoring-rules";
import type { PlayoffMatchupRow } from "@/types/database";

type Admin = ReturnType<typeof createAdminClient>;

/** Known awards dates by season; others fall back to typical dates. */
const AWARDS_DATES: Record<number, { nominations: string; oscars: string }> = {
  2026: { nominations: "2027-01-21", oscars: "2027-03-14" },
};

export function awardsDates(season: number) {
  return AWARDS_DATES[season] ?? { nominations: `${season + 1}-01-25`, oscars: `${season + 1}-03-15` };
}

/** Days after each announcement before results lock (lets data and admin fixes catch up). */
const RESULT_GRACE_DAYS = 2;

function plusDays(date: string, days: number): string {
  return new Date(new Date(`${date}T00:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

export const PLAYOFF_SIZE_LARGE = 4;
export const SMALL_GUILD_CUTOFF = 6;

interface Standing {
  critic_id: string;
  wins: number;
  losses: number;
  points: number;
}

async function regularStandings(admin: Admin, guildId: string, season: number) {
  const [{ data: members }, { data: matchups }] = await Promise.all([
    admin.from("guild_critics").select("critic_id").eq("guild_id", guildId),
    admin
      .from("matchups")
      .select("critic_a_id, critic_b_id, winner_id, is_final, is_bye, matchup_scores(critic_id, total_score)")
      .eq("guild_id", guildId)
      .eq("season_year", season),
  ]);
  type M = {
    critic_a_id: string;
    critic_b_id: string;
    winner_id: string | null;
    is_final: boolean;
    is_bye: boolean;
    matchup_scores: Array<{ critic_id: string; total_score: number }>;
  };
  const rows = (matchups ?? []) as unknown as M[];
  const map = new Map<string, Standing>((members ?? []).map((m) => [m.critic_id, { critic_id: m.critic_id, wins: 0, losses: 0, points: 0 }]));
  for (const m of rows) {
    if (m.is_bye) continue;
    for (const s of m.matchup_scores ?? []) {
      const st = map.get(s.critic_id);
      if (st) st.points += Number(s.total_score);
    }
    if (m.is_final && m.winner_id) {
      for (const id of [m.critic_a_id, m.critic_b_id]) {
        const st = map.get(id);
        if (!st) continue;
        if (id === m.winner_id) st.wins++;
        else st.losses++;
      }
    }
  }
  const allFinal = rows.length > 0 && rows.every((m) => m.is_final);
  const standings = [...map.values()].sort((a, b) => b.wins - a.wins || a.losses - b.losses || b.points - a.points);
  return { standings, allFinal };
}

/** Movies (ids) on a critic's roster that started in their release month. */
async function eligibleMovies(admin: Admin, guildId: string, season: number, criticId: string, maxStarters: number): Promise<string[]> {
  const { data } = await admin
    .from("rosters")
    .select("roster_movies(movie_id, is_starter, movies(release_date, popularity))")
    .eq("guild_id", guildId)
    .eq("critic_id", criticId)
    .eq("season_year", season)
    .maybeSingle();
  type R = { roster_movies: Array<{ movie_id: string; is_starter: boolean | null; movies: { release_date: string | null; popularity: number | null } | null }> };
  const lineup = ((data as unknown as R | null)?.roster_movies ?? [])
    .filter((rm) => rm.movies)
    .map((rm) => ({ movie_id: rm.movie_id, release_date: rm.movies!.release_date, popularity: rm.movies!.popularity, is_starter: rm.is_starter }));
  const ids = new Set<string>();
  for (const { month } of seasonMonths()) effectiveStarters(lineup, month, maxStarters, season).forEach((id) => ids.add(id));
  return [...ids];
}

async function awardsFor(admin: Admin, movieIds: string[]): Promise<Map<string, AwardCounts>> {
  if (!movieIds.length) return new Map();
  const { data } = await admin.from("movie_awards").select("*").in("movie_id", movieIds);
  return new Map((data ?? []).map((a) => [a.movie_id, a]));
}

/** Creates brackets, scores open playoff matchups and advances winners. Call daily. */
export async function runPlayoffs(now: Date = new Date(), guildId?: string): Promise<{ created: number; scored: number }> {
  const admin = createAdminClient();
  // One guild (the simulator), or every real guild (the nightly job).
  const sims = await simGuildIds(admin);
  const inScope = (id: string) => (guildId ? id === guildId : !sims.has(id));
  let created = 0;
  let scored = 0;

  // 1. Create brackets for guild seasons whose regular season is fully final.
  const { data: seasons } = await admin.from("matchups").select("guild_id, season_year");
  const keys = [...new Set((seasons ?? []).filter((m) => inScope(m.guild_id)).map((m) => `${m.guild_id}|${m.season_year}`))];
  for (const k of keys) {
    const [guildId, s] = k.split("|");
    const season = Number(s);
    const { count } = await admin
      .from("playoff_matchups")
      .select("id", { count: "exact", head: true })
      .eq("guild_id", guildId)
      .eq("season_year", season);
    if ((count ?? 0) > 0) continue;
    const { standings, allFinal } = await regularStandings(admin, guildId, season);
    if (!allFinal || standings.length < 2) continue;
    if (standings.length >= SMALL_GUILD_CUTOFF) {
      const [s1, s2, s3, s4] = standings;
      await admin.from("playoff_matchups").insert([
        { guild_id: guildId, season_year: season, round: "semifinal", slot: 1, critic_a_id: s1.critic_id, critic_b_id: s4.critic_id, seed_a: 1, seed_b: 4 },
        { guild_id: guildId, season_year: season, round: "semifinal", slot: 2, critic_a_id: s2.critic_id, critic_b_id: s3.critic_id, seed_a: 2, seed_b: 3 },
      ]);
    } else {
      const [s1, s2] = standings;
      await admin.from("playoff_matchups").insert({
        guild_id: guildId, season_year: season, round: "final", slot: 1, critic_a_id: s1.critic_id, critic_b_id: s2.critic_id, seed_a: 1, seed_b: 2,
      });
    }
    created++;
  }

  // 2. Score open playoff matchups (semifinals first so finals can be created in the same run).
  for (const round of ["semifinal", "final"] as const) {
    const { data: open } = await admin.from("playoff_matchups").select("*").eq("round", round).eq("is_final", false);
    for (const m of ((open ?? []) as PlayoffMatchupRow[]).filter((x) => inScope(x.guild_id))) {
      const { data: guild } = await admin.from("guilds").select("max_starters_per_month").eq("id", m.guild_id).single();
      const maxStarters = guild?.max_starters_per_month ?? DEFAULT_MAX_STARTERS;
      const [aIds, bIds] = await Promise.all([
        eligibleMovies(admin, m.guild_id, m.season_year, m.critic_a_id, maxStarters),
        eligibleMovies(admin, m.guild_id, m.season_year, m.critic_b_id, maxStarters),
      ]);
      const awards = await awardsFor(admin, [...aIds, ...bIds]);
      const pts = round === "semifinal" ? semifinalPoints : finalPoints;
      const score = (ids: string[]) => Math.round(ids.reduce((n, id) => n + pts(awards.get(id)), 0) * 100) / 100;
      const scoreA = score(aIds);
      const scoreB = score(bIds);
      const dates = awardsDates(m.season_year);
      const lockOn = plusDays(round === "semifinal" ? dates.nominations : dates.oscars, RESULT_GRACE_DAYS);
      const done = todayUtc(now) >= lockOn;
      // Ties go to the higher seed (lower number).
      const winner = scoreA > scoreB ? m.critic_a_id : scoreB > scoreA ? m.critic_b_id : m.seed_a < m.seed_b ? m.critic_a_id : m.critic_b_id;
      await admin
        .from("playoff_matchups")
        .update({ score_a: scoreA, score_b: scoreB, ...(done ? { is_final: true, winner_id: winner } : {}) })
        .eq("id", m.id);
      scored++;
    }

    if (round === "semifinal") {
      // Advance: both semis final and no final yet → create the final.
      const { data: semis } = await admin.from("playoff_matchups").select("*").eq("round", "semifinal").eq("is_final", true);
      const byGuild = new Map<string, PlayoffMatchupRow[]>();
      for (const sm of ((semis ?? []) as PlayoffMatchupRow[]).filter((x) => inScope(x.guild_id))) {
        const key = `${sm.guild_id}|${sm.season_year}`;
        byGuild.set(key, [...(byGuild.get(key) ?? []), sm]);
      }
      for (const [key, list] of byGuild) {
        if (list.length < 2) continue;
        const [guildId, s] = key.split("|");
        const { count } = await admin
          .from("playoff_matchups")
          .select("id", { count: "exact", head: true })
          .eq("guild_id", guildId)
          .eq("season_year", Number(s))
          .eq("round", "final");
        if ((count ?? 0) > 0) continue;
        const seedOf = (sm: PlayoffMatchupRow) => (sm.winner_id === sm.critic_a_id ? sm.seed_a : sm.seed_b);
        const [x, y] = list.sort((a, b) => seedOf(a) - seedOf(b));
        await admin.from("playoff_matchups").insert({
          guild_id: guildId,
          season_year: Number(s),
          round: "final",
          slot: 1,
          critic_a_id: x.winner_id!,
          critic_b_id: y.winner_id!,
          seed_a: seedOf(x),
          seed_b: seedOf(y),
        });
      }
    }
  }
  return { created, scored };
}

export interface PlayoffSide {
  critic_id: string;
  name: string;
  seed: number;
  score: number | null;
  movies: Array<{ id: string; title: string; poster_url: string | null; awards: AwardCounts | null }>;
}

export interface PlayoffView {
  matchups: Array<{ id: string; round: "semifinal" | "final"; is_final: boolean; winner_id: string | null; a: PlayoffSide; b: PlayoffSide }>;
  dates: { nominations: string; oscars: string };
  standings: Array<Standing & { name: string }>;
  regularSeasonOver: boolean;
}

export async function getPlayoffs(guildId: string): Promise<PlayoffView> {
  const admin = createAdminClient();
  const { data: guild } = await admin.from("guilds").select("season_year, max_starters_per_month").eq("id", guildId).single();
  const season = guild?.season_year ?? new Date().getUTCFullYear();
  const maxStarters = guild?.max_starters_per_month ?? DEFAULT_MAX_STARTERS;
  const [{ data: rows }, { standings, allFinal }, { data: profiles }] = await Promise.all([
    admin.from("playoff_matchups").select("*").eq("guild_id", guildId).eq("season_year", season).order("round", { ascending: false }).order("slot"),
    regularStandings(admin, guildId, season),
    admin.from("guild_critics").select("critic_id, profiles(display_name)").eq("guild_id", guildId),
  ]);
  const name = (id: string) =>
    ((profiles ?? []) as unknown as Array<{ critic_id: string; profiles: { display_name: string } | null }>).find((p) => p.critic_id === id)?.profiles
      ?.display_name ?? "Critic";

  const side = async (criticId: string, seed: number, score: number | null): Promise<PlayoffSide> => {
    const ids = await eligibleMovies(admin, guildId, season, criticId, maxStarters);
    const [{ data: movies }, awards] = await Promise.all([
      ids.length ? admin.from("movies").select("id, title, poster_url").in("id", ids) : Promise.resolve({ data: [] as Array<{ id: string; title: string; poster_url: string | null }> }),
      awardsFor(admin, ids),
    ]);
    return {
      critic_id: criticId,
      name: name(criticId),
      seed,
      score: score === null ? null : Number(score),
      movies: (movies ?? [])
        .map((m) => ({ ...m, awards: awards.get(m.id) ?? null }))
        .sort((x, y) => finalPoints(y.awards) + semifinalPoints(y.awards) - (finalPoints(x.awards) + semifinalPoints(x.awards))),
    };
  };

  const matchups = await Promise.all(
    ((rows ?? []) as PlayoffMatchupRow[]).map(async (m) => ({
      id: m.id,
      round: m.round,
      is_final: m.is_final,
      winner_id: m.winner_id,
      a: await side(m.critic_a_id, m.seed_a, m.score_a),
      b: await side(m.critic_b_id, m.seed_b, m.score_b),
    }))
  );
  return {
    matchups,
    dates: awardsDates(season),
    standings: standings.map((s) => ({ ...s, name: name(s.critic_id) })),
    regularSeasonOver: allFinal,
  };
}
