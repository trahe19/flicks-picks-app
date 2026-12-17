/**
 * Monthly lineup rules — pure functions shared by server and UI.
 *
 *  • A movie belongs to the season month it RELEASES in.
 *  • Each month, up to `maxStarters` of your movies from that month start and score.
 *  • is_starter: true = you started it, false = benched, null = automatic
 *    (the most anticipated — highest popularity — fill the open spots).
 *  • A movie's box office + reviews are counted over its first 28 days.
 *  • A movie LOCKS on release day (no lineup change, drop or trade) and
 *    unlocks once its month is final (28 days after the month ends).
 */
import { nextPeriodStartFor, getSeasonYear, SEASON_START_MONTH } from "@/utils/season";

export const SCORING_WINDOW_DAYS = 28;
export const DEFAULT_BENCH_SIZE = 3;
export const DEFAULT_MAX_STARTERS = 3;

export interface LineupMovie {
  movie_id: string;
  release_date: string | null;
  popularity: number | null;
  is_starter: boolean | null | undefined;
}

const DAY_MS = 86_400_000;

function utcDate(d: string): Date {
  return new Date(`${d.slice(0, 10)}T00:00:00Z`);
}

export function todayUtc(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Season month (1–12) a movie scores in, or null when it has no release date. */
export function releaseMonth(releaseDate: string | null): number | null {
  if (!releaseDate) return null;
  return Number(releaseDate.slice(5, 7));
}

export function isReleased(releaseDate: string | null, now: Date = new Date()): boolean {
  return releaseDate !== null && releaseDate.slice(0, 10) <= todayUtc(now);
}

/** "YYYY-MM-DD" when a movie's 28-day scoring window closes. */
export function windowCloseDate(releaseDate: string): string {
  return new Date(utcDate(releaseDate).getTime() + SCORING_WINDOW_DAYS * DAY_MS).toISOString().slice(0, 10);
}

export function isWindowClosed(releaseDate: string | null, now: Date = new Date()): boolean {
  return releaseDate !== null && windowCloseDate(releaseDate) <= todayUtc(now);
}

/** "YYYY-MM-DD" when a season month's results become final (every window from that month has closed). */
export function monthFinalDate(seasonYear: number, month: number): string {
  return windowCloseDate(nextPeriodStartFor(seasonYear, month));
}

export function isMonthFinal(seasonYear: number, month: number, now: Date = new Date()): boolean {
  return monthFinalDate(seasonYear, month) <= todayUtc(now);
}

/** Locked = released and its month isn't final yet. Locked movies can't change lineup, be dropped or traded. */
export function isMovieLocked(releaseDate: string | null, now: Date = new Date()): boolean {
  if (!isReleased(releaseDate, now)) return false;
  const month = releaseMonth(releaseDate)!;
  const season = getSeasonYear(utcDate(releaseDate!));
  return !isMonthFinal(season, month, now);
}

/** The movies that start for a given month (ids), honoring explicit choices first, then popularity. */
export function effectiveStarters(movies: LineupMovie[], month: number, maxStarters: number): Set<string> {
  const inMonth = movies.filter((m) => releaseMonth(m.release_date) === month && m.is_starter !== false);
  const byPop = (a: LineupMovie, b: LineupMovie) => (b.popularity ?? 0) - (a.popularity ?? 0);
  const chosen = inMonth.filter((m) => m.is_starter === true).sort(byPop);
  const auto = inMonth.filter((m) => m.is_starter == null).sort(byPop);
  return new Set([...chosen, ...auto].slice(0, maxStarters).map((m) => m.movie_id));
}

/** Season months (in season order) from `fromMonth` through March. */
export function monthsRemaining(fromMonth: number): number[] {
  const order = Array.from({ length: 12 }, (_, i) => ((SEASON_START_MONTH - 1 + i) % 12) + 1);
  const idx = order.indexOf(fromMonth);
  return idx < 0 ? order : order.slice(idx);
}

/** Roster size for a draft held now: one per month left (including this one) + bench. */
export function rosterSizeFor(now: Date = new Date(), benchSize: number = DEFAULT_BENCH_SIZE): number {
  return monthsRemaining(now.getUTCMonth() + 1).length + benchSize;
}
