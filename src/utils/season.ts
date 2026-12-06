// Season runs April (month 4) through March (month 3) of the following year.
// e.g., Season 2025 = April 2025 – March 2026

export const SEASON_START_MONTH = 4; // April
export const SEASON_END_MONTH = 3;   // March

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Returns the season year for a given date. April 2025 = season 2025; January 2026 = season 2025. */
export function getSeasonYear(date: Date = new Date()): number {
  const month = date.getMonth() + 1; // 1-based
  const year = date.getFullYear();
  return month < SEASON_START_MONTH ? year - 1 : year;
}

/** Returns the current active season year. */
export function currentSeasonYear(): number {
  return getSeasonYear(new Date());
}

/** Returns ordered months for a season (April → March). */
export function seasonMonths(): Array<{ month: number; label: string }> {
  const months = [];
  for (let i = 0; i < 12; i++) {
    const month = ((SEASON_START_MONTH - 1 + i) % 12) + 1;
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

/** First and last release dates that belong to a season (April 1 → March 31). */
export function seasonWindow(seasonYear: number): { from: string; to: string } {
  return { from: `${seasonYear}-04-01`, to: `${seasonYear + 1}-03-31` };
}

/** True once a season month has fully ended. */
export function isSeasonMonthOver(seasonYear: number, month: number, now: Date = new Date()): boolean {
  return new Date(`${nextPeriodStartFor(seasonYear, month)}T00:00:00Z`) <= now;
}
