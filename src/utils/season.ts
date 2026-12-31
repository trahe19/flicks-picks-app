// Season 2026 = movies released April–December 2026 (the regular season, one
// matchup per month). January–March 2027 is awards season: the playoffs
// (Golden Globes + Oscar nominations, then awards night).

export const SEASON_START_MONTH = 4;  // April
export const REGULAR_SEASON_END_MONTH = 12; // December

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Season a release date belongs to (its calendar year). Also the season a new guild drafts for. */
export function getSeasonYear(date: Date = new Date()): number {
  return date.getUTCFullYear();
}

/** The season you'd start or draft for today. In Jan–Mar that's the upcoming season. */
export function currentSeasonYear(): number {
  return getSeasonYear(new Date());
}

/** Regular-season months in order (April → December). */
export function seasonMonths(): Array<{ month: number; label: string }> {
  const months = [];
  for (let month = SEASON_START_MONTH; month <= REGULAR_SEASON_END_MONTH; month++) {
    months.push({ month, label: MONTH_NAMES[month - 1] });
  }
  return months;
}

/** Returns all matchup month/year pairs for a given season. */
export function seasonMatchupMonths(
  seasonYear: number
): Array<{ month: number; year: number; label: string }> {
  return seasonMonths().map(({ month, label }) => ({
    month,
    year: month >= SEASON_START_MONTH ? seasonYear : seasonYear + 1,
    label,
  }));
}

/** Formats a month+year as a readable label. */
export function formatMatchupMonth(month: number, year: number): string {
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

/** Returns true if the given month/year is in or before the current month. */
export function isMatchupComplete(month: number, year: number): boolean {
  const now = new Date();
  const matchupDate = new Date(year, month - 1, 1);
  return matchupDate <= now;
}

/** Calendar year a season month falls in (Apr–Dec = seasonYear, Jan–Mar = seasonYear + 1). */
export function calendarYearForSeasonMonth(seasonYear: number, month: number): number {
  return month >= SEASON_START_MONTH ? seasonYear : seasonYear + 1;
}

/** "YYYY-MM-01" for a season month. */
export function periodStartFor(seasonYear: number, month: number): string {
  const y = calendarYearForSeasonMonth(seasonYear, month);
  return `${y}-${String(month).padStart(2, "0")}-01`;
}

/** "YYYY-MM-01" of the month after a season month. */
export function nextPeriodStartFor(seasonYear: number, month: number): string {
  const y = calendarYearForSeasonMonth(seasonYear, month);
  const d = new Date(Date.UTC(y, month, 1)); // month is 1-based → this is the following month
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

/** "YYYY-MM-01" for the current month (UTC). */
export function currentPeriodStart(now: Date = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

/** First and last release dates that belong to a season (April 1 → December 31). */
export function seasonWindow(seasonYear: number): { from: string; to: string } {
  return { from: `${seasonYear}-04-01`, to: `${seasonYear}-12-31` };
}

/**
 * First release date in the draft pool: tomorrow (movies that already opened are out,
 * since their opening weekend is known), but never before the season starts.
 */
export function draftPoolStart(seasonYear: number, now: Date = new Date()): string {
  const tomorrow = new Date(now.getTime() + 86_400_000).toISOString().slice(0, 10);
  const start = `${seasonYear}-04-01`;
  return tomorrow > start ? tomorrow : start;
}

/** True once a season month has fully ended. */
export function isSeasonMonthOver(seasonYear: number, month: number, now: Date = new Date()): boolean {
  return new Date(`${nextPeriodStartFor(seasonYear, month)}T00:00:00Z`) <= now;
}
