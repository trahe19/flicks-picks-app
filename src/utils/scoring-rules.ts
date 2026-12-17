/**
 * FlicksPicks scoring rules — pure functions shared by the scorer and the UI.
 *
 * Regular season (April–December): each STARTER scores in its release month,
 * using its first 4 weeks in theaters (US/domestic numbers):
 *   Box Office = Gross + Profit
 *     Gross   1 pt per $2M up to $100M, then 1 pt per $10M after that
 *     Profit  15 × log2(gross ÷ budget): earn your budget back = 0, double it = +15,
 *             half of it = −15 (floored at −45). No budget reported → 0.
 *   Critics  (avg of Rotten Tomatoes + Metacritic − 50) ÷ 2, +10 bonus at 90+
 *   Audience (IMDb rating − 6.0) × 5
 *
 * Playoffs (awards season) — only movies that started in their release month:
 *   Golden Globe win 3 · Oscar nomination 2 · Oscar win 5 · Best Picture win +15
 */

export const PROFIT_POINTS_PER_DOUBLING = 15;
export const PROFIT_FLOOR = -45;
export const CRITICS_PICK_THRESHOLD = 90;
export const CRITICS_PICK_BONUS = 10;

export const PLAYOFF_POINTS = {
  globeWin: 3,
  oscarNomination: 2,
  oscarWin: 5,
  bestPictureWin: 15,
} as const;

export interface ScoringStats {
  box_office_usd: number | null;
  budget_usd?: number | null;
  rt_score: number | null;
  meta_score: number | null;
  imdb_rating: number | null;
}

export interface MoviePoints {
  gross: number;
  profit: number;
  critics: number;
  audience: number;
  boxOffice: number; // gross + profit
  reviews: number;   // critics + audience
  total: number;
}

export function grossPoints(boxOfficeUsd: number | null | undefined): number {
  if (!boxOfficeUsd || boxOfficeUsd <= 0) return 0;
  const m = Number(boxOfficeUsd) / 1_000_000;
  return m <= 100 ? m / 2 : 50 + (m - 100) / 10;
}

export function profitPoints(boxOfficeUsd: number | null | undefined, budgetUsd: number | null | undefined): number {
  if (!boxOfficeUsd || boxOfficeUsd <= 0 || !budgetUsd || budgetUsd <= 0) return 0;
  const p = PROFIT_POINTS_PER_DOUBLING * Math.log2(Number(boxOfficeUsd) / Number(budgetUsd));
  return Math.max(PROFIT_FLOOR, p);
}

export function criticScore(rt: number | null, meta: number | null): number | null {
  const scores = [rt, meta].filter((s): s is number => s !== null && s !== undefined);
  if (!scores.length) return null;
  return scores.reduce((a, b) => a + Number(b), 0) / scores.length;
}

export function criticPoints(rt: number | null, meta: number | null): number {
  const s = criticScore(rt, meta);
  if (s === null) return 0;
  return (s - 50) / 2 + (s >= CRITICS_PICK_THRESHOLD ? CRITICS_PICK_BONUS : 0);
}

export function audiencePoints(imdb: number | null): number {
  if (imdb === null || imdb === undefined) return 0;
  return (Number(imdb) - 6) * 5;
}

export function moviePoints(stats: ScoringStats | null | undefined): MoviePoints {
  if (!stats) return { gross: 0, profit: 0, critics: 0, audience: 0, boxOffice: 0, reviews: 0, total: 0 };
  const gross = grossPoints(stats.box_office_usd);
  const profit = profitPoints(stats.box_office_usd, stats.budget_usd ?? null);
  const critics = criticPoints(stats.rt_score, stats.meta_score);
  const audience = audiencePoints(stats.imdb_rating);
  return {
    gross: r2(gross),
    profit: r2(profit),
    critics: r2(critics),
    audience: r2(audience),
    boxOffice: r2(gross + profit),
    reviews: r2(critics + audience),
    total: r2(gross + profit + critics + audience),
  };
}

export interface AwardCounts {
  globe_wins: number;
  oscar_nominations: number;
  oscar_wins: number;
  best_picture_win: boolean;
}

/** Semifinal ("Globes & Noms") points for one movie. */
export function semifinalPoints(a: AwardCounts | null | undefined): number {
  if (!a) return 0;
  return a.globe_wins * PLAYOFF_POINTS.globeWin + a.oscar_nominations * PLAYOFF_POINTS.oscarNomination;
}

/** Final ("Oscar Night") points for one movie. */
export function finalPoints(a: AwardCounts | null | undefined): number {
  if (!a) return 0;
  return a.oscar_wins * PLAYOFF_POINTS.oscarWin + (a.best_picture_win ? PLAYOFF_POINTS.bestPictureWin : 0);
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}
