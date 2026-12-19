/**
 * Daily GOAT Draft streak, kept on this device (localStorage). A gentle habit
 * loop: play once a day to keep the flame going. No penalties, no nagging.
 */
export interface Streak {
  count: number;
  best: number;
  last: string | null; // YYYY-MM-DD of the last day played
}

const KEY = "goat-streak";

export function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function yesterday(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return dayKey(d);
}

export function readStreak(): Streak {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Streak | null;
    if (!s) return { count: 0, best: 0, last: null };
    // A missed day resets the visible count (best is kept).
    if (s.last !== dayKey() && s.last !== yesterday()) return { ...s, count: 0 };
    return s;
  } catch {
    return { count: 0, best: 0, last: null };
  }
}

export function recordDailyPlay(): Streak {
  const today = dayKey();
  const cur = readStreak();
  if (cur.last === today) return cur;
  const count = cur.last === yesterday() ? cur.count + 1 : 1;
  const next = { count, best: Math.max(cur.best, count), last: today };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage blocked */
  }
  return next;
}
