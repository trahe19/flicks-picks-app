/**
 * Arcade: Box Office Call. Predict a movie's US opening weekend (Fri–Sun, previews included).
 *
 *  • Accuracy = the smaller number divided by the bigger one, rounded to a whole percent, so it
 *    always lands between 0% and 100%. Too high and too low count the same: half the real
 *    opening is 50%, and so is double it.
 *  • Your rating is your average accuracy with a few 50% calls folded in, so a handful of lucky
 *    guesses can't top someone with a long, steady record.
 *  • Predictions lock when the movie opens (midnight Eastern on its US release date).
 */

/** Whole-number accuracy, 0–100: smaller of the two over the bigger. */
export function accuracy(predicted: number, actual: number): number {
  if (!(actual > 0) || !(predicted > 0)) return 0;
  return Math.round((Math.min(predicted, actual) / Math.max(predicted, actual)) * 100);
}

/** Calls of 50% folded into everyone's average, so volume matters. */
export const PRIOR_CALLS = 5;
export const PRIOR_ACCURACY = 50;

export function rating(accs: number[]): number {
  const sum = accs.reduce((n, a) => n + a, 0);
  return Math.round((sum + PRIOR_CALLS * PRIOR_ACCURACY) / (accs.length + PRIOR_CALLS));
}

export interface PredictorStats {
  calls: number;
  scored: number;
  average: number | null;
  rating: number;
  best: number | null;
}

export function statsFor(accs: number[], pending: number): PredictorStats {
  return {
    calls: accs.length + pending,
    scored: accs.length,
    average: accs.length ? Math.round(accs.reduce((n, a) => n + a, 0) / accs.length) : null,
    rating: rating(accs),
    best: accs.length ? Math.max(...accs) : null,
  };
}

export interface Badge {
  key: string;
  label: string;
  description: string;
}

/** Badges from your record and where you rank among everyone with scored calls. */
export function badgesFor(s: PredictorStats, rank: number | null, players: number, bullseyes: number): Badge[] {
  const out: Badge[] = [];
  const top = (share: number) => rank !== null && players >= 5 && rank <= Math.max(1, Math.ceil(players * share));
  if (rank === 1 && s.scored >= 10) out.push({ key: "oracle", label: "Box Office Oracle", description: "#1 Box Office Call rating" });
  else if (top(0.05) && s.scored >= 10) out.push({ key: "elite", label: "Top 5% Caller", description: "Top 5% Box Office Call rating (10+ calls)" });
  else if (top(0.2) && s.scored >= 5) out.push({ key: "pro", label: "Top 20% Caller", description: "Top 20% Box Office Call rating (5+ calls)" });
  if (bullseyes > 0) out.push({ key: "bullseye", label: "Bullseye", description: "A call 98% accurate or better" });
  if (s.scored >= 25) out.push({ key: "veteran", label: "Veteran Caller", description: "25 scored calls" });
  return out;
}

/** Predictions close at midnight Eastern on the US release date. */
export function lockAt(releaseDate: string): Date {
  // Midnight ET ≈ 05:00 UTC (04:00 in daylight time); use 04:00 UTC so we never lock late.
  return new Date(`${releaseDate}T04:00:00Z`);
}

export function isLocked(releaseDate: string | null, now: Date = new Date()): boolean {
  return !releaseDate || now >= lockAt(releaseDate);
}

/** "$45.2M" style. */
export function formatMoney(usd: number): string {
  if (usd >= 1e9) return `$${(usd / 1e9).toFixed(2)}B`;
  if (usd >= 1e6) return `$${(usd / 1e6).toFixed(1)}M`;
  if (usd >= 1e3) return `$${Math.round(usd / 1e3)}K`;
  return `$${usd}`;
}
