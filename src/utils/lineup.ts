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
import { nextPeriodStartFor, getSeasonYear, seasonMonths, seasonWindow } from "@/utils/season";

export const SCORING_WINDOW_DAYS = 28;
/** Box office sources report late, so a movie's 28-day numbers are frozen 7 days after its window closes. */
export const DATA_GRACE_DAYS = 7;
export const DEFAULT_BENCH_SIZE = 3;
/** Movies that can start in one month. 2 by default (stacking a month pays, but leaves gaps to fill
 * from the Vault); commissioners can raise it to 3 for bigger swings. */
export const DEFAULT_MAX_STARTERS = 2;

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

/**
 * Season month (4–12) a movie scores in. Null when it has no release date or, if a
 * season is given, when it now opens outside that season (e.g. delayed to next year).
 */
export function releaseMonth(releaseDate: string | null, seasonYear?: number): number | null {
  if (!releaseDate) return null;
  if (seasonYear !== undefined) {
    const { from, to } = seasonWindow(seasonYear);
    if (releaseDate < from || releaseDate > to) return null;
  }
  return Number(releaseDate.slice(5, 7));
}

export function isReleased(releaseDate: string | null, now: Date = new Date()): boolean {
  return releaseDate !== null && releaseDate.slice(0, 10) <= todayUtc(now);
}

/** "YYYY-MM-DD" when a movie's 28-day scoring window closes. */
export function windowCloseDate(releaseDate: string): string {
  return new Date(utcDate(releaseDate).getTime() + SCORING_WINDOW_DAYS * DAY_MS).toISOString().slice(0, 10);
}

/** "YYYY-MM-DD" when a movie's 28-day numbers are frozen (window close + data grace). */
export function statsFreezeDate(releaseDate: string): string {
  return new Date(utcDate(releaseDate).getTime() + (SCORING_WINDOW_DAYS + DATA_GRACE_DAYS) * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

/** True once a movie's scoring numbers are frozen. */
export function isWindowClosed(releaseDate: string | null, now: Date = new Date()): boolean {
  return releaseDate !== null && statsFreezeDate(releaseDate) <= todayUtc(now);
}

/** "YYYY-MM-DD" when a season month's results become final (every movie from that month is frozen). */
export function monthFinalDate(seasonYear: number, month: number): string {
  return statsFreezeDate(nextPeriodStartFor(seasonYear, month));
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
/**
 * Who starts in a month: the critic's own picks first; when the league has auto-fill on,
 * open spots go to the most anticipated unchosen movies. With auto-fill off, an empty spot stays empty.
 */
export function effectiveStarters(movies: LineupMovie[], month: number, maxStarters: number, seasonYear: number, autoFill = true): Set<string> {
  const inMonth = movies.filter((m) => releaseMonth(m.release_date, seasonYear) === month && m.is_starter !== false);
  const byPop = (a: LineupMovie, b: LineupMovie) => (b.popularity ?? 0) - (a.popularity ?? 0);
  const chosen = inMonth.filter((m) => m.is_starter === true).sort(byPop);
  const auto = autoFill ? inMonth.filter((m) => m.is_starter == null).sort(byPop) : [];
  return new Set([...chosen, ...auto].slice(0, maxStarters).map((m) => m.movie_id));
}

/** Regular-season months still to play for a season (including the current month). */
export function monthsRemaining(seasonYear: number, now: Date = new Date()): number[] {
  const all = seasonMonths().map((m) => m.month);
  const year = now.getUTCFullYear();
  if (year < seasonYear) return all;
  if (year > seasonYear) return [];
  const month = now.getUTCMonth() + 1;
  return all.filter((m) => m >= month);
}

/** Roster size for a draft held now: one per month left (including this one) + bench. */
export function rosterSizeFor(seasonYear: number, now: Date = new Date(), benchSize: number = DEFAULT_BENCH_SIZE): number {
  const months = monthsRemaining(seasonYear, now).length;
  return months === 0 ? 0 : months + benchSize;
}
