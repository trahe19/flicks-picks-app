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
