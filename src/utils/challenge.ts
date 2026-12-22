/**
 * Monthly Challenge (Arcade): a salary-cap contest on each month's new releases.
 * Pick 3 movies, 2 actors and 1 director under the cap; score with the
 * same fantasy points as leagues. Pure helpers (client + server).
 */
import { statsFreezeDate } from "@/utils/lineup";

export const SALARY_CAP = 100_000;
export type ChallengeKind = "movie" | "actor" | "director";
export type SlotKey = "movie1" | "movie2" | "movie3" | "actor1" | "actor2" | "director";

export const SLOTS: Array<{ key: SlotKey; label: string; accepts: ChallengeKind[] }> = [
  { key: "movie1", label: "Movie", accepts: ["movie"] },
  { key: "movie2", label: "Movie", accepts: ["movie"] },
  { key: "movie3", label: "Movie", accepts: ["movie"] },
  { key: "actor1", label: "Actor", accepts: ["actor"] },
  { key: "actor2", label: "Actor", accepts: ["actor"] },
  { key: "director", label: "Director", accepts: ["director"] },
];

/**
 * Tuned like daily fantasy sports (tested on real monthly pools):
 *  • The dream lineup (priciest pick in every spot) costs ~1.5× the cap, so the best lineup you can
 *    afford reaches ~70–75% of it: two or three real compromises, never impossible.
 *  • Stars cost a premium (salary grows faster than expected points), which spreads prices out so
 *    there are true bargains, and "stars and scrubs" and "balanced" lineups both compete.
 */
export const DREAM_OVER_CAP = 1.5;
export const MIN_SALARY = 2_000;
const MAX_SALARY = 50_000; // a mega-blockbuster can cost half the cap
const STAR_PREMIUM = 1.3;

/** Buzz → expected value for a movie (diminishing returns, so one mega-hit doesn't price everyone else at the floor). */
export function movieValue(popularity: number): number {
  return Math.pow(Math.max(0, popularity), 0.7);
}

/**
 * Salaries by expected points, normalized per month: whatever the month looks like, buying the
 * priciest pick in every spot costs DREAM_OVER_CAP × the cap. Stacked months spread that across
 * many good picks (each cheaper); thin months pile it onto the few (each pricier). Supply and demand.
 */
export function priceItems(items: Array<{ key: string; kind: ChallengeKind; value: number }>, cap = SALARY_CAP): Map<string, number> {
  const out = new Map<string, number>();
  if (!items.length) return out;
  // The dream lineup: the top values that fill the slots.
  const weight = (v: number) => Math.pow(Math.max(0, v), STAR_PREMIUM);
  const dreamValue = SLOTS.reduce((sum, slot, i) => {
    const kind = slot.accepts[0];
    const rank = SLOTS.slice(0, i).filter((s) => s.accepts[0] === kind).length; // 2nd actor slot → 2nd-best actor
    const sorted = items.filter((x) => x.kind === kind).map((x) => weight(x.value)).sort((a, b) => b - a);
    return sum + (sorted[rank] ?? 0);
  }, 0);
  const budget = DREAM_OVER_CAP * cap - MIN_SALARY * SLOTS.length;
  const perValue = dreamValue > 0 ? budget / dreamValue : 0;
  for (const it of items) {
    const raw = MIN_SALARY + weight(it.value) * perValue;
    out.set(it.key, Math.min(MAX_SALARY, Math.max(MIN_SALARY, Math.round(raw / 100) * 100)));
  }
  return out;
}

export function kindOfKey(key: string): ChallengeKind | null {
  const k = key.split(":")[0];
  return k === "movie" || k === "actor" || k === "director" ? k : null;
}

/** "YYYY-MM" for a date. */
export function monthKey(d: Date): string {
  return d.toISOString().slice(0, 7);
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  return monthKey(new Date(Date.UTC(y, m - 1 + n, 1, 12)));
}

export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1, 12)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

/** Lineups lock at midnight Eastern as the month starts (05:00 UTC). */
export function lockTime(month: string): Date {
  return new Date(`${month}-01T05:00:00Z`);
}

/** Results are final once every movie from the month has its 4-week numbers frozen. */
export function finalDate(month: string): string {
  // Calendar months (not season months: January here is January of that year).
  return statsFreezeDate(`${addMonths(month, 1)}-01`);
}

export type ChallengeStatus = "open" | "live" | "final";

export function challengeStatus(month: string, now: Date = new Date()): ChallengeStatus {
  if (now < lockTime(month)) return "open";
  return now.toISOString().slice(0, 10) >= finalDate(month) ? "final" : "live";
}

/** The month you can still enter (the next one to lock). */
export function openMonth(now: Date = new Date()): string {
  const thisMonth = monthKey(now);
  return now < lockTime(thisMonth) ? thisMonth : addMonths(thisMonth, 1);
}

export interface PickInput {
  slot: SlotKey;
  key: string;
}

/** Checks a lineup's shape and budget. Returns an error message, or null if it's valid. */
export function validateLineup(picks: PickInput[], salaryOf: (key: string) => number | undefined): string | null {
  if (picks.length !== SLOTS.length) return "Fill all six spots.";
  const seen = new Set<string>();
  let total = 0;
  for (const slot of SLOTS) {
    const p = picks.find((x) => x.slot === slot.key);
    if (!p) return `Your ${slot.label.toLowerCase()} spot is empty.`;
    const kind = kindOfKey(p.key);
    if (!kind || !slot.accepts.includes(kind)) return `That pick can't go in the ${slot.label.toLowerCase()} spot.`;
    if (seen.has(p.key)) return "You picked the same thing twice.";
    seen.add(p.key);
    const salary = salaryOf(p.key);
    if (salary === undefined) return "One of your picks isn't in this month's pool.";
    total += salary;
  }
  if (total > SALARY_CAP) return `That's $${total.toLocaleString()}, over the $${SALARY_CAP.toLocaleString()} cap.`;
  return null;
}

/**
 * The best possible lineup for a pool with known points (3 movies, 2 actors, a director,
 * under the cap). Exact: a small knapsack per kind, then the cheapest way to combine them.
 */
export function bestLineup(items: Array<{ key: string; kind: ChallengeKind; salary: number; points: number }>): { points: number; keys: string[] } {
  const UNIT = 100;
  const C = Math.floor(SALARY_CAP / UNIT);
  const NEED: Record<ChallengeKind, number> = { movie: 3, actor: 2, director: 1 };
  type Best = { pts: number; keys: string[] } | null;
  // For one kind: best[cost] picking exactly NEED items costing exactly `cost` units.
  const perKind = (kind: ChallengeKind): Best[] => {
    const need = NEED[kind];
    let dp: Best[][] = Array.from({ length: need + 1 }, () => Array<Best>(C + 1).fill(null));
    dp[0][0] = { pts: 0, keys: [] };
    for (const it of items.filter((x) => x.kind === kind)) {
      const w = Math.ceil(it.salary / UNIT);
      const next = dp.map((row) => row.slice());
      for (let n = 0; n < need; n++) {
        for (let c = 0; c + w <= C; c++) {
          const cur = dp[n][c];
          if (!cur) continue;
          const cand = cur.pts + it.points;
          const tgt = next[n + 1][c + w];
          if (!tgt || cand > tgt.pts) next[n + 1][c + w] = { pts: cand, keys: [...cur.keys, it.key] };
        }
      }
      dp = next;
    }
    return dp[need];
  };
  const combine = (a: Best[], b: Best[]): Best[] => {
    const out: Best[] = Array<Best>(C + 1).fill(null);
    for (let i = 0; i <= C; i++) {
      const x = a[i];
      if (!x) continue;
      for (let j = 0; i + j <= C; j++) {
        const y = b[j];
        if (!y) continue;
        const pts = x.pts + y.pts;
        const cur = out[i + j];
        if (!cur || pts > cur.pts) out[i + j] = { pts, keys: [...x.keys, ...y.keys] };
      }
    }
    return out;
  };
  const all = combine(combine(perKind("movie"), perKind("actor")), perKind("director"));
  let best: Best = null;
  for (const b of all) if (b && (!best || b.pts > best.pts)) best = b;
  return best ? { points: Math.round(best.pts * 100) / 100, keys: best.keys } : { points: 0, keys: [] };
}

/** Your points as a share of the best possible lineup, 0–100. */
export function lineupAccuracy(points: number, best: number): number {
  if (best <= 0) return points >= best ? 100 : 0;
  return Math.max(0, Math.min(100, Math.round((points / best) * 1000) / 10));
}
