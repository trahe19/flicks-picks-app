import { rankedAllTime, rankedAllTimePeople } from "@/utils/goat";
import { normalize } from "@/utils/fuzzy";

/**
 * Hall of Fame = the top 10 of the All-Time Greats (movies, directors, lead actors).
 * Anything in it gets the gold treatment across the site.
 */
export const HALL_OF_FAME_SIZE = 10;

const key = (title: string, year?: number | null) => `${normalize(title)}|${year ?? ""}`;

const MOVIES = new Map(
  rankedAllTime()
    .slice(0, HALL_OF_FAME_SIZE)
    .map((m, i) => [key(m.title, m.year), i + 1] as const),
);
const DIRECTORS = new Map(rankedAllTimePeople("director").slice(0, HALL_OF_FAME_SIZE).map((p, i) => [normalize(p.name), i + 1] as const));
const ACTORS = new Map(rankedAllTimePeople("actor").slice(0, HALL_OF_FAME_SIZE).map((p, i) => [normalize(p.name), i + 1] as const));

/** Hall of Fame rank (1–10) for a movie, matched on title + release year. */
export function movieHofRank(title: string, year: number | null | undefined): number | null {
  if (!year) return null;
  return MOVIES.get(key(title, year)) ?? MOVIES.get(key(title, year - 1)) ?? MOVIES.get(key(title, year + 1)) ?? null;
}

/** Hall of Fame rank (1–10) for a director or actor. */
export function personHofRank(name: string, kind: "director" | "actor"): number | null {
  return (kind === "director" ? DIRECTORS : ACTORS).get(normalize(name)) ?? null;
}
