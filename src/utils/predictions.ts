/**
 * Arcade: Box Office Call. Predict a movie's US opening weekend (Fri–Sun, previews included).
 *
 *  • Accuracy = 100% minus how far off you were, as a share of the real number (never below 0).
 *  • Your rating blends your average accuracy with a few "average" calls, so a handful of
 *    lucky guesses can't top someone with a long, steady record.
 *  • Predictions lock when the movie opens (midnight Eastern on its US release date).
 */

export function accuracy(predicted: number, actual: number): number {
  if (!(actual > 0) || !(predicted > 0)) return 0;
  return Math.round(Math.max(0, 100 - (Math.abs(predicted - actual) / actual) * 100) * 10) / 10;
}

/** Calls of 50% folded into everyone's average, so volume matters. */
export const PRIOR_CALLS = 5;
export const PRIOR_ACCURACY = 50;

export function rating(accuracies: number[]): number {
  const sum = accuracies.reduce((n, a) => n + a, 0);
  return Math.round(((sum + PRIOR_CALLS * PRIOR_ACCURACY) / (accuracies.length + PRIOR_CALLS)) * 10) / 10;
}

export interface PredictorStats {
  calls: number;
  scored: number;
  average: number | null;
  rating: number;
  best: number | null;
}

export function statsFor(accuracies: number[], pending: number): PredictorStats {
  return {
    calls: accuracies.length + pending,
    scored: accuracies.length,
    average: accuracies.length ? Math.round((accuracies.reduce((n, a) => n + a, 0) / accuracies.length) * 10) / 10 : null,
    rating: rating(accuracies),
    best: accuracies.length ? Math.max(...accuracies) : null,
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
  if (bullseyes > 0) out.push({ key: "bullseye", label: "Bullseye", description: "A call within 2% of the real opening" });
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
