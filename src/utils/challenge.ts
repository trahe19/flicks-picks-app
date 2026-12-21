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
