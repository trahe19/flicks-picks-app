/**
 * Daily Arcade streak: consecutive days with any daily game played (GOAT Draft, Quiz, Frame by Frame, Movie Grid, Higher or Lower).
 * Days come from the account (server, any device) merged with this device's own list,
 * so plays before signing in still count. No penalties, no nagging.
 */
export interface Streak {
  count: number;
  best: number;
  last: string | null; // YYYY-MM-DD of the last day played
}

const DAYS_KEY = "arcade-days";
const OLD_KEY = "goat-streak"; // earlier format: { count, best, last }

export function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Today in US Eastern time: every daily game rolls over at midnight Eastern, for everyone. */
export function easternDay(offsetDays = 0): string {
  const d = new Date(new Date(Date.now() + offsetDays * 86_400_000).toLocaleString("en-US", { timeZone: "America/New_York" }));
  return dayKey(d);
}

function shift(day: string, by: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return dayKey(new Date(y, m - 1, d + by));
}

/** Days played on this device (includes the old streak format, rebuilt into days). */
function localDays(): string[] {
  try {
    const days = JSON.parse(localStorage.getItem(DAYS_KEY) ?? "[]") as string[];
    const old = JSON.parse(localStorage.getItem(OLD_KEY) ?? "null") as Streak | null;
    if (old?.last) for (let i = 0; i < Math.max(old.count, 1); i++) days.push(shift(old.last, -i));
    return days;
  } catch {
    return [];
  }
}

/** Streak from a list of played days, as of today on this device. */
export function streakFrom(days: Iterable<string>): Streak {
  const set = new Set([...days].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)));
  if (!set.size) return { count: 0, best: 0, last: null };
  const sorted = [...set].sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of sorted) {
    run = prev && shift(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  const today = dayKey();
  let cur = set.has(today) ? today : set.has(shift(today, -1)) ? shift(today, -1) : null;
  let count = 0;
  while (cur && set.has(cur)) {
    count++;
    cur = shift(cur, -1);
  }
  return { count, best, last: sorted[sorted.length - 1] };
}

export function readStreak(serverDays: string[] = []): Streak {
  return streakFrom([...localDays(), ...serverDays]);
}

/** Mark today as played on this device (the server copy is saved with the score). */
export function recordDailyPlay(): void {
  try {
    const days = new Set(JSON.parse(localStorage.getItem(DAYS_KEY) ?? "[]") as string[]);
    days.add(dayKey());
    localStorage.setItem(DAYS_KEY, JSON.stringify([...days].sort().slice(-400)));
  } catch {
    /* storage blocked */
  }
}
