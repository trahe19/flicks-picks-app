/**
 * FlicksPicks scoring rules — pure functions shared by the scorer and the UI.
 *
 * Regular season (April–December): each STARTER scores in its release month,
 * using its first 4 weeks in theaters (US/domestic numbers):
 *   Box Office = Gross + Profit
 *     Gross   1 pt per $2M up to $100M, then 1 pt per $10M after that
 *     Profit  15 × log2(gross ÷ budget): earn your budget back = 0, double it = +15,
 *             half of it = −15 (floored at −45). No budget reported → 0.
 *             Profit counts once the 4-week numbers are frozen (an opening weekend
 *             against a full budget would swing live scores wildly).
 *             No US box office reported yet → shown as such, and the movie can't score below 0.
 *   Critics  (avg of Rotten Tomatoes + Metacritic − 50) ÷ 2
 *   Audience (IMDb rating − 6.0) × 5
 *   Bonuses  Critics' Pick (critics 90+) +10 · Crowd Pleaser (IMDb 8.0+) +5 ·
 *            Indie Darling (budget ≤ $20M, critics 80+) +10 ·
 *            Sleeper Hit (4-week gross ≥ 4× budget) +10 · Blockbuster ($200M+ in 4 weeks) +10
 *
 * Playoffs (awards season) — only movies that started in their release month:
 *   Golden Globe win 3 · Oscar nomination 2 · Oscar win 5 · Best Picture win +15
 */

export const PROFIT_POINTS_PER_DOUBLING = 15;
export const PROFIT_FLOOR = -45;
/** Profit tops out at 8× the budget (+45), the mirror of the floor, so tiny-budget hits shine without breaking the game. */
export const PROFIT_CAP = 45;
export interface BonusRule {
  key: string;
  label: string;
  points: number;
  description: string;
}

export const BONUSES: BonusRule[] = [
  { key: "critics_pick", label: "Critics' Pick", points: 10, description: "Critics rave" },
  { key: "crowd_pleaser", label: "Crowd Pleaser", points: 5, description: "Audiences love it" },
  { key: "indie_darling", label: "Indie Darling", points: 10, description: "A small movie critics adore" },
  { key: "sleeper_hit", label: "Sleeper Hit", points: 10, description: "Earns many times its budget" },
  { key: "blockbuster", label: "Blockbuster", points: 10, description: "A true box office smash" },
];

export const PLAYOFF_POINTS = {
  globeWin: 3,
  oscarNomination: 2,
  oscarWin: 5,
  bestPictureWin: 15,
} as const;

// ── Commissioner switches ─────────────────────────────────────────────────────

export const CATEGORIES = [
  { key: "gross", label: "Gross", description: "US box office in its first four weeks" },
  { key: "profit", label: "Profit", description: "How it does against its budget, good or bad" },
  { key: "critics", label: "Critics", description: "Rotten Tomatoes and Metacritic" },
  { key: "audience", label: "Audience", description: "IMDb audience rating" },
] as const;

export type CategoryKey = (typeof CATEGORIES)[number]["key"];

export interface ScoringRules {
  categories: Record<CategoryKey, boolean>;
  bonuses: Record<string, boolean>;
}

export const DEFAULT_RULES: ScoringRules = {
  categories: { gross: true, profit: true, critics: true, audience: true },
  bonuses: { critics_pick: true, crowd_pleaser: true, indie_darling: true, sleeper_hit: true, blockbuster: true },
};

/** Reads a guild's scoring_config.rules (anything missing = on). */
export function parseRules(config: unknown): ScoringRules {
  const r = (config as { rules?: Partial<ScoringRules> } | null)?.rules ?? {};
  return {
    categories: { ...DEFAULT_RULES.categories, ...(r.categories ?? {}) },
    bonuses: { ...DEFAULT_RULES.bonuses, ...(r.bonuses ?? {}) },
  };
}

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
  bonus: number;
  bonuses: string[];   // labels of earned bonuses
  boxOffice: number;   // gross + profit
  reviews: number;     // critics + audience
  profitPending: boolean;
  /** Reviews are in but no US box office has been reported (OMDb blank). Scores can't go below 0 while this is true. */
  boxOfficeMissing: boolean;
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
  return Math.min(PROFIT_CAP, Math.max(PROFIT_FLOOR, p));
}

export function criticScore(rt: number | null, meta: number | null): number | null {
  const scores = [rt, meta].filter((s): s is number => s !== null && s !== undefined);
  if (!scores.length) return null;
  return scores.reduce((a, b) => a + Number(b), 0) / scores.length;
}

export function criticPoints(rt: number | null, meta: number | null): number {
  const s = criticScore(rt, meta);
  if (s === null) return 0;
  return (s - 50) / 2;
}

/** Bonuses a movie has earned. Budget-based ones need the frozen 4-week numbers (final = true). */
export function earnedBonuses(stats: ScoringStats, final: boolean): BonusRule[] {
  const critic = criticScore(stats.rt_score, stats.meta_score);
  const gross = Number(stats.box_office_usd ?? 0);
  const budget = Number(stats.budget_usd ?? 0);
  const has = (key: string): boolean => {
    switch (key) {
      case "critics_pick":
        return critic !== null && critic >= 90;
      case "crowd_pleaser":
        return stats.imdb_rating !== null && Number(stats.imdb_rating) >= 8;
      case "indie_darling":
        return budget > 0 && budget <= 20_000_000 && critic !== null && critic >= 80;
      case "sleeper_hit":
        return final && budget > 0 && gross >= 4 * budget;
      case "blockbuster":
        return gross >= 200_000_000;
      default:
        return false;
    }
  };
  return BONUSES.filter((b) => has(b.key));
}

export function audiencePoints(imdb: number | null): number {
  if (imdb === null || imdb === undefined) return 0;
  return (Number(imdb) - 6) * 5;
}

/**
 * Points for one movie. `final` = its 4-week numbers are frozen; until then profit
 * and the Sleeper Hit bonus are pending.
 */
export function moviePoints(stats: ScoringStats | null | undefined, final = true, rules: ScoringRules = DEFAULT_RULES): MoviePoints {
  const on = rules.categories;
  if (!stats)
    return { gross: 0, profit: 0, critics: 0, audience: 0, bonus: 0, bonuses: [], boxOffice: 0, reviews: 0, profitPending: !final && on.profit, boxOfficeMissing: false, total: 0 };
  const gross = on.gross ? grossPoints(stats.box_office_usd) : 0;
  const profit = on.profit && final ? profitPoints(stats.box_office_usd, stats.budget_usd ?? null) : 0;
  const critics = on.critics ? criticPoints(stats.rt_score, stats.meta_score) : 0;
  const audience = on.audience ? audiencePoints(stats.imdb_rating) : 0;
  const earned = earnedBonuses(stats, final).filter((b) => rules.bonuses[b.key] !== false);
  const bonus = earned.reduce((n, b) => n + b.points, 0);
  // A missing box office number is a data gap, not a flop: until it's reported the movie
  // keeps its review points but can't drag a lineup below zero.
  const boxOfficeMissing = on.gross && !(Number(stats.box_office_usd) > 0);
  const sum = gross + profit + critics + audience + bonus;
  return {
    gross: r2(gross),
    profit: r2(profit),
    critics: r2(critics),
    audience: r2(audience),
    bonus,
    bonuses: earned.map((b) => b.label),
    boxOffice: r2(gross + profit),
    reviews: r2(critics + audience),
    profitPending: !final && on.profit,
    boxOfficeMissing,
    total: r2(boxOfficeMissing ? Math.max(0, sum) : sum),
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

/** Final ("Awards Night") points for one movie. */
export function finalPoints(a: AwardCounts | null | undefined): number {
  if (!a) return 0;
  return a.oscar_wins * PLAYOFF_POINTS.oscarWin + (a.best_picture_win ? PLAYOFF_POINTS.bestPictureWin : 0);
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}
