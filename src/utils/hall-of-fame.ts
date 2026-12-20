import { rankedAllTime, rankedAllTimePeople, tierFor, type Tier } from "@/utils/goat";
import { normalize } from "@/utils/fuzzy";

/**
 * Hall of Fame tiers from the FlicksPicks 100 (all eras):
 *   Platinum = top 10, Gold = 11–25, for movies, directors and stars.
 *   Women in Film: the top 10 of the women lists also get Gold if not already tiered.
 * Anything with a tier gets the platinum/gold treatment across the site.
 */
export interface HofEntry {
  rank: number;
  tier: Exclude<Tier, null>;
  /** e.g. "Movies", "Directors", "Women in Film" */
  list: string;
  /** Which All-Time view to link to. */
  view: "movies" | "directors" | "actors" | "women";
}

const key = (title: string, year?: number | null) => `${normalize(title)}|${year ?? ""}`;

const MOVIES = new Map<string, HofEntry>();
rankedAllTime().forEach((m, i) => {
  const tier = tierFor(i + 1);
  if (tier) MOVIES.set(key(m.title, m.year), { rank: i + 1, tier, list: "Movies", view: "movies" });
});

const PEOPLE = new Map<string, HofEntry>();
const setPerson = (kind: "director" | "actor", name: string, e: HofEntry) => {
  const id = `${kind}|${normalize(name)}`;
  if (!PEOPLE.has(id)) PEOPLE.set(id, e);
};
for (const kind of ["director", "actor"] as const) {
  rankedAllTimePeople(kind).forEach((p, i) => {
    const tier = tierFor(i + 1);
    if (tier) setPerson(kind, p.name, { rank: i + 1, tier, list: kind === "director" ? "Directors" : "Actors", view: kind === "director" ? "directors" : "actors" });
  });
}
for (const kind of ["director", "actor"] as const) {
  rankedAllTimePeople(kind, { women: true })
    .slice(0, 10)
    .forEach((p, i) => setPerson(kind, p.name, { rank: i + 1, tier: "gold", list: "Women in Film", view: "women" }));
}

/** Tier for a movie, matched on title + release year (±1 for date quirks). */
export function movieHof(title: string, year: number | null | undefined): HofEntry | null {
  if (!year) return null;
  return MOVIES.get(key(title, year)) ?? MOVIES.get(key(title, year - 1)) ?? MOVIES.get(key(title, year + 1)) ?? null;
}

/** Tier for a director or star. */
export function personHof(name: string, kind: "director" | "actor"): HofEntry | null {
  return PEOPLE.get(`${kind}|${normalize(name)}`) ?? null;
}

/** The movie's spot on the FlicksPicks 100 (with its numbers), if it's on the list. */
export function allTimeEntry(title: string, year: number | null | undefined) {
  if (!year) return null;
  const list = rankedAllTime();
  const k = (t: string) => normalize(t);
  const i = list.findIndex((m) => k(m.title) === k(title) && Math.abs(m.year - year) <= 1);
  return i < 0 ? null : { movie: list[i], rank: i + 1 };
}
