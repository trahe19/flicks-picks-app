/**
 * Practice seasons replay past years, but the free data (TMDB/OMDB) only has each movie's final
 * domestic total, not what it made in its first 4 weeks. Real guilds save the 4-week number on
 * day 28 as it happens. For a replayed season we estimate it from the final total using typical
 * box office patterns: how much of a movie's run usually lands in its first 28 days (holiday and
 * family movies play longer; horror is front-loaded), and how a run builds day by day.
 * A real day-28 snapshot is always used instead when we have one.
 */

const DAY = 86_400_000;

function utc(d: string): number {
  return new Date(`${d.slice(0, 10)}T00:00:00Z`).getTime();
}

/** Typical share of a movie's final domestic total earned in its first 28 days. */
export function fourWeekShare(release: string | null, genres: string[] = []): number {
  const month = release ? Number(release.slice(5, 7)) : 0;
  // Holiday releases have long runs; summer is busy but competitive; the rest of the year is in between.
  let share = month === 11 || month === 12 ? 0.74 : month === 6 || month === 7 ? 0.82 : 0.86;
  const g = genres.map((x) => x.toLowerCase());
  if (g.includes("horror")) share += 0.05; // front-loaded
  if (g.includes("animation") || g.includes("family")) share -= 0.07; // long legs
  return Math.min(0.95, Math.max(0.6, share));
}

/** How much of the 4-week total a movie has made N days after opening (typical run shape). */
const CURVE: Array<[number, number]> = [
  [0, 0], [1, 0.18], [3, 0.42], [7, 0.57], [10, 0.66], [14, 0.78], [17, 0.84], [21, 0.92], [24, 0.96], [28, 1],
];
export function fourWeekProgress(days: number): number {
  if (days <= 0) return 0;
  if (days >= 28) return 1;
  for (let i = 1; i < CURVE.length; i++) {
    const [d1, v1] = CURVE[i];
    if (days <= d1) {
      const [d0, v0] = CURVE[i - 1];
      return v0 + ((v1 - v0) * (days - d0)) / (d1 - d0);
    }
  }
  return 1;
}

/** True when a saved 4-week snapshot was taken around day 28 (a real one, not a later total). */
export function isRealSnapshot(release: string | null, capturedAt: string | null | undefined): boolean {
  if (!release || !capturedAt) return false;
  const days = (new Date(capturedAt).getTime() - utc(release)) / DAY;
  return days >= 27 && days <= 40;
}

export function daysSince(release: string, now: Date): number {
  return Math.floor((now.getTime() - utc(release)) / DAY);
}
