/** Cinematic streak: consecutive days opening the app. Pure, shared by server and browser. */

/** Milestones, named like a film's run. */
export const STREAK_MILESTONES: Array<{ days: number; name: string }> = [
  { days: 3, name: "Opening weekend" },
  { days: 7, name: "Week one" },
  { days: 14, name: "Two-week run" },
  { days: 30, name: "Box office hit" },
  { days: 50, name: "Held over" },
  { days: 100, name: "Blockbuster" },
  { days: 200, name: "Franchise" },
  { days: 365, name: "Instant classic" },
];

/** The milestone you've reached (null under 3 days). */
export function streakTitle(days: number): string | null {
  let name: string | null = null;
  for (const m of STREAK_MILESTONES) if (days >= m.days) name = m.name;
  return name;
}

/** The milestone exactly at this many days, for the one-time celebration. */
export const milestoneAt = (days: number) => STREAK_MILESTONES.find((m) => m.days === days) ?? null;

const prev = (day: string) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

/** Current run ending today (today counts: you're here) and the best run ever. */
export function computeStreak(days: string[], today: string): { current: number; best: number } {
  const set = new Set(days);
  set.add(today);
  let current = 0;
  for (let d = today; set.has(d); d = prev(d)) current++;
  const sorted = [...set].sort();
  let best = 0;
  let run = 0;
  let last = "";
  for (const d of sorted) {
    run = last && prev(d) === last ? run + 1 : 1;
    best = Math.max(best, run);
    last = d;
  }
  return { current, best };
}
