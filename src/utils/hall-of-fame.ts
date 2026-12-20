import { rankedAllTime, rankedAllTimePeople, ERA_LABEL, eraOf, type Era } from "@/utils/goat";
import { normalize } from "@/utils/fuzzy";

/**
 * Hall of Fame = the top 10 of the All-Time Greats in each era (Golden Era before
 * 1980, New Gen after), for movies, directors and stars, plus the top 10 women
 * directors and leading women. Anything in it gets the gold treatment.
 */
export const HALL_OF_FAME_SIZE = 10;

export interface HofEntry {
  rank: number;
  /** e.g. "Golden Era", "New Gen", "Women directors" */
  label: string;
  /** Which All-Time list to link to. */
  view: "movies" | "directors" | "actors" | "women-directors" | "women-actors";
  era?: Exclude<Era, "all">;
}

const key = (title: string, year?: number | null) => `${normalize(title)}|${year ?? ""}`;

const MOVIES = new Map<string, HofEntry>();
for (const era of ["golden", "newgen"] as const) {
  rankedAllTime(era)
    .slice(0, HALL_OF_FAME_SIZE)
    .forEach((m, i) => MOVIES.set(key(m.title, m.year), { rank: i + 1, label: ERA_LABEL[era], view: "movies", era }));
}

const PEOPLE = new Map<string, HofEntry[]>();
const addPeople = (k: "director" | "actor", entries: { name: string }[], make: (i: number) => HofEntry) =>
  entries.slice(0, HALL_OF_FAME_SIZE).forEach((p, i) => {
    const id = `${k}|${normalize(p.name)}`;
    PEOPLE.set(id, [...(PEOPLE.get(id) ?? []), make(i)]);
  });
for (const era of ["golden", "newgen"] as const) {
  addPeople("director", rankedAllTimePeople("director", { era }), (i) => ({ rank: i + 1, label: ERA_LABEL[era], view: "directors", era }));
  addPeople("actor", rankedAllTimePeople("actor", { era }), (i) => ({ rank: i + 1, label: ERA_LABEL[era], view: "actors", era }));
}
addPeople("director", rankedAllTimePeople("director", { women: true }), (i) => ({ rank: i + 1, label: "Women directors", view: "women-directors" }));
addPeople("actor", rankedAllTimePeople("actor", { women: true }), (i) => ({ rank: i + 1, label: "Leading women", view: "women-actors" }));

/** Hall of Fame entry for a movie, matched on title + release year (±1 for date quirks). */
export function movieHof(title: string, year: number | null | undefined): HofEntry | null {
  if (!year) return null;
  return MOVIES.get(key(title, year)) ?? MOVIES.get(key(title, year - 1)) ?? MOVIES.get(key(title, year + 1)) ?? null;
}

/** Every Hall of Fame list a director or star is in (best rank first). */
export function personHof(name: string, kind: "director" | "actor"): HofEntry[] {
  return [...(PEOPLE.get(`${kind}|${normalize(name)}`) ?? [])].sort((a, b) => a.rank - b.rank);
}

export { eraOf };
