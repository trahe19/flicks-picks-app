/**
 * Monthly Challenge (Arcade): a salary-cap contest on each month's new releases.
 * Pick 3 movies, 1 actor, 1 director and 1 flex under the cap; score with the
 * same fantasy points as leagues. Pure helpers (client + server).
 */
import { statsFreezeDate } from "@/utils/lineup";

export const SALARY_CAP = 50_000;
export type ChallengeKind = "movie" | "actor" | "director";
export type SlotKey = "movie1" | "movie2" | "movie3" | "actor" | "director" | "flex";

export const SLOTS: Array<{ key: SlotKey; label: string; accepts: ChallengeKind[] }> = [
  { key: "movie1", label: "Movie", accepts: ["movie"] },
  { key: "movie2", label: "Movie", accepts: ["movie"] },
  { key: "movie3", label: "Movie", accepts: ["movie"] },
  { key: "actor", label: "Actor", accepts: ["actor"] },
  { key: "director", label: "Director", accepts: ["director"] },
  { key: "flex", label: "Flex", accepts: ["movie", "actor", "director"] },
];

/** Salary ranges by kind: the most anticipated cost the most. */
const RANGE: Record<ChallengeKind, [number, number]> = {
  movie: [3_000, 12_000],
  actor: [2_500, 9_000],
  director: [2_000, 8_000],
};

/** Salary for the item at `index` (0 = most popular) of `count` items of a kind. Rounded to $100. */
export function salaryFor(kind: ChallengeKind, index: number, count: number): number {
  const [lo, hi] = RANGE[kind];
  const p = count <= 1 ? 0 : index / (count - 1); // 0 = top, 1 = bottom
  const raw = hi - (hi - lo) * Math.pow(p, 0.6); // stars stay pricey, the long tail gets cheap fast
  return Math.round(raw / 100) * 100;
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
