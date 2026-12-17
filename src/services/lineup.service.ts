/**
 * Lineups: who starts each month, plus the daily housekeeping that freezes
 * lineups at release and captures each movie's 28-day stats.
 * SERVER-ONLY. Writes use the service role after the caller is validated.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { withStats } from "@/services/movie.service";
import type { Movie, MovieStats, MovieWithStats } from "@/types";
import {
  effectiveStarters,
  isMovieLocked,
  isReleased,
  isWindowClosed,
  releaseMonth,
  rosterSizeFor,
  DEFAULT_BENCH_SIZE,
  DEFAULT_MAX_STARTERS,
  type LineupMovie,
} from "@/utils/lineup";
import { seasonMonths } from "@/utils/season";

type Admin = ReturnType<typeof createAdminClient>;

export interface LineupEntry {
  movie: MovieWithStats;
  is_starter: boolean | null;
  starting: boolean;   // effective, after auto-fill
  locked: boolean;
  acquired_via: string;
}

export interface LineupMonth {
  month: number;
  label: string;
  entries: LineupEntry[];   // movies releasing that month
  starters: number;
}

export interface LineupView {
  rosterId: string | null;
  maxStarters: number;
  benchSize: number;
  rosterLimit: number;
  rosterCount: number;
  months: LineupMonth[];
  undated: LineupEntry[];
}

export async function getGuildSettings(admin: Admin, guildId: string) {
  const { data } = await admin
    .from("guilds")
    .select("id, owner_id, season_year, max_roster_size, bench_size, max_starters_per_month, vault_budget")
    .eq("id", guildId)
    .single();
  if (!data) throw new Error("Guild not found");
  return {
    ...data,
    bench_size: data.bench_size ?? DEFAULT_BENCH_SIZE,
    max_starters_per_month: data.max_starters_per_month ?? DEFAULT_MAX_STARTERS,
    vault_budget: data.vault_budget ?? 100,
  };
}

export async function assertMember(admin: Admin, guildId: string, criticId: string): Promise<void> {
  const { data } = await admin
    .from("guild_critics")
    .select("critic_id")
    .eq("guild_id", guildId)
    .eq("critic_id", criticId)
    .maybeSingle();
  if (!data) throw new Error("You're not in this guild.");
}

type RosterMovieJoin = {
  movie_id: string;
  is_starter: boolean | null;
  acquired_via: string;
  movies: (Movie & { movie_stats?: MovieStats | MovieStats[] | null }) | null;
};

export async function loadRoster(admin: Admin, guildId: string, criticId: string, seasonYear: number) {
  const { data } = await admin
    .from("rosters")
    .select("id, roster_movies(movie_id, is_starter, acquired_via, movies(*, movie_stats(*)))")
    .eq("guild_id", guildId)
    .eq("critic_id", criticId)
    .eq("season_year", seasonYear)
    .maybeSingle();
  const row = data as unknown as { id: string; roster_movies: RosterMovieJoin[] } | null;
  return {
    rosterId: row?.id ?? null,
    movies: (row?.roster_movies ?? []).filter((rm) => rm.movies),
  };
}

export async function getLineup(guildId: string, criticId: string): Promise<LineupView> {
  const admin = createAdminClient();
  const guild = await getGuildSettings(admin, guildId);
  const { rosterId, movies } = await loadRoster(admin, guildId, criticId, guild.season_year);
  const lineupInput: LineupMovie[] = movies.map((rm) => ({
    movie_id: rm.movie_id,
    release_date: rm.movies!.release_date,
    popularity: rm.movies!.popularity,
    is_starter: rm.is_starter,
  }));

  const toEntry = (rm: RosterMovieJoin, starting: boolean): LineupEntry => ({
    movie: withStats(rm.movies!),
    is_starter: rm.is_starter,
    starting,
    locked: isMovieLocked(rm.movies!.release_date),
    acquired_via: rm.acquired_via,
  });

  const months: LineupMonth[] = seasonMonths().map(({ month, label }) => {
    const starters = effectiveStarters(lineupInput, month, guild.max_starters_per_month);
    const entries = movies
      .filter((rm) => releaseMonth(rm.movies!.release_date) === month)
      .map((rm) => toEntry(rm, starters.has(rm.movie_id)))
      .sort(
        (a, b) =>
          Number(b.starting) - Number(a.starting) ||
          (a.movie.release_date ?? "").localeCompare(b.movie.release_date ?? "")
      );
    return { month, label, entries, starters: starters.size };
  });

  return {
    rosterId,
    maxStarters: guild.max_starters_per_month,
    benchSize: guild.bench_size,
    rosterLimit: guild.max_roster_size,
    rosterCount: movies.length,
    months,
    undated: movies.filter((rm) => !rm.movies!.release_date).map((rm) => toEntry(rm, false)),
  };
}

/** Start or bench one of your movies. Throws a readable message when not allowed. */
export async function setStarter(guildId: string, criticId: string, movieId: string, start: boolean): Promise<void> {
  const admin = createAdminClient();
  await assertMember(admin, guildId, criticId);
  const guild = await getGuildSettings(admin, guildId);
  const { rosterId, movies } = await loadRoster(admin, guildId, criticId, guild.season_year);
  const target = movies.find((rm) => rm.movie_id === movieId);
  if (!rosterId || !target) throw new Error("That movie isn't on your roster.");
  if (isReleased(target.movies!.release_date)) throw new Error("This movie is already in theaters — its spot is locked.");
  const month = releaseMonth(target.movies!.release_date);
  if (month === null) throw new Error("This movie has no release date yet.");

  if (start) {
    const chosen = movies.filter(
      (rm) => rm.movie_id !== movieId && rm.is_starter === true && releaseMonth(rm.movies!.release_date) === month
    );
    if (chosen.length >= guild.max_starters_per_month) {
      throw new Error(`You already have ${guild.max_starters_per_month} starters this month. Bench one first.`);
    }
  }
  const { error } = await admin
    .from("roster_movies")
    .update({ is_starter: start })
    .eq("roster_id", rosterId)
    .eq("movie_id", movieId);
  if (error) throw new Error(error.message);
}

// ── Daily housekeeping ───────────────────────────────────────────────────────

/** Turns "automatic" into a fixed start/bench for every movie that has released. */
export async function freezeReleasedLineups(seasonYear: number): Promise<number> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("rosters")
    .select("id, guild_id, roster_movies(movie_id, is_starter, movies(release_date, popularity))")
    .eq("season_year", seasonYear);
  type Row = {
    id: string;
    guild_id: string;
    roster_movies: Array<{ movie_id: string; is_starter: boolean | null; movies: { release_date: string | null; popularity: number | null } | null }>;
  };
  const rows = (data ?? []) as unknown as Row[];
  if (!rows.length) return 0;

  const guildIds = [...new Set(rows.map((r) => r.guild_id))];
  const { data: guilds } = await admin.from("guilds").select("id, max_starters_per_month").in("id", guildIds);
  const maxFor = new Map((guilds ?? []).map((g) => [g.id, g.max_starters_per_month ?? DEFAULT_MAX_STARTERS]));

  let frozen = 0;
  for (const r of rows) {
    const input: LineupMovie[] = r.roster_movies
      .filter((rm) => rm.movies)
      .map((rm) => ({ movie_id: rm.movie_id, release_date: rm.movies!.release_date, popularity: rm.movies!.popularity, is_starter: rm.is_starter }));
    const toFreeze = input.filter((m) => m.is_starter == null && isReleased(m.release_date));
    if (!toFreeze.length) continue;
    const months = [...new Set(toFreeze.map((m) => releaseMonth(m.release_date)!))];
    for (const month of months) {
      const starters = effectiveStarters(input, month, maxFor.get(r.guild_id) ?? DEFAULT_MAX_STARTERS);
      for (const m of toFreeze.filter((x) => releaseMonth(x.release_date) === month)) {
        const start = starters.has(m.movie_id);
        await admin.from("roster_movies").update({ is_starter: start }).eq("roster_id", r.id).eq("movie_id", m.movie_id);
        m.is_starter = start; // keep later months' calculation consistent
        frozen++;
      }
    }
  }
  return frozen;
}

/** Saves stats for rostered movies whose 28-day window has closed (once per movie). */
export async function captureWindowStats(movieIds: string[]): Promise<number> {
  if (!movieIds.length) return 0;
  const admin = createAdminClient();
  const [{ data: movies }, { data: existing }] = await Promise.all([
    admin.from("movies").select("id, release_date").in("id", movieIds),
    admin.from("movie_window_stats").select("movie_id").in("movie_id", movieIds),
  ]);
  const have = new Set((existing ?? []).map((e) => e.movie_id));
  const closed = (movies ?? []).filter((m) => !have.has(m.id) && isWindowClosed(m.release_date)).map((m) => m.id);
  if (!closed.length) return 0;
  const { data: stats } = await admin.from("movie_stats").select("*").in("movie_id", closed);
  const rows = (stats ?? []).map((s) => ({
    movie_id: s.movie_id,
    box_office_usd: s.box_office_usd,
    budget_usd: s.budget_usd,
    rt_score: s.rt_score,
    meta_score: s.meta_score,
    imdb_rating: s.imdb_rating,
    audience_score: s.audience_score,
  }));
  if (!rows.length) return 0;
  const { error } = await admin.from("movie_window_stats").upsert(rows, { onConflict: "movie_id", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  return rows.length;
}

/** Roster size for a new draft in this guild: months left + bench. */
export function draftRoundsFor(seasonYear: number, benchSize: number, now: Date = new Date()): number {
  return rosterSizeFor(seasonYear, now, benchSize);
}
