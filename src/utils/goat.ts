import { moviePoints } from "@/utils/scoring-rules";
import { AWARD_POINTS } from "@/utils/playoffs";
import { ALL_TIME_MOVIES, GENRE_LABEL, WOMEN, type AllTimeMovie, type GoatGenre } from "@/content/all-time-movies";

// ── Scoring ─────────────────────────────────────────────────────────────────
// Scored exactly like the season game: box office (US gross, here in today's
// dollars), critics, audience and the game's bonuses, plus Oscar wins at the
// playoff values (Best Picture worth the most). Budgets aren't on file for the
// classics, so there's no profit category here.

export interface GoatBreakdown {
  boxOffice: number;
  critics: number;
  audience: number;
  awards: number;
  total: number;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export function goatScore(m: AllTimeMovie): GoatBreakdown {
  const p = moviePoints({ box_office_usd: m.adj * 1_000_000, budget_usd: null, rt_score: m.rt, meta_score: null, imdb_rating: m.imdb }, true);
  const oscars = Math.max(0, m.wins - (m.bp ? 1 : 0)) * AWARD_POINTS.oscars.major.win + (m.bp ? AWARD_POINTS.oscars.picture.win : 0);
  const awards = p.bonus + oscars;
  return { boxOffice: r1(p.gross), critics: r1(p.critics), audience: r1(p.audience), awards: r1(awards), total: r1(p.gross + p.critics + p.audience + awards) };
}

export const GOAT_RULES = [
  { label: "Box office", detail: "US gross in today's dollars, on the game's box office scale" },
  { label: "Critics", detail: "Critic scores, same as the game" },
  { label: "Audience", detail: "Audience rating, same as the game" },
  { label: "Bonuses & Oscars", detail: "The game's bonuses, plus Oscar wins at playoff values (Best Picture most)" },
];

// ── The FlicksPicks 100: eras, qualifying bar, tiers ─────────────────────────

/** Three eras of moviegoing. */
export type Era = "all" | "classic" | "newhollywood" | "modern";
export const ERAS: { key: Exclude<Era, "all">; label: string; years: string; blurb: string }[] = [
  { key: "classic", label: "Classic Hollywood", years: "before 1970", blurb: "Studio-system epics, musicals and Hitchcock." },
  { key: "newhollywood", label: "New Hollywood", years: "1970–1999", blurb: "Auteurs, the first blockbusters and the VHS boom." },
  { key: "modern", label: "The Modern Era", years: "2000 on", blurb: "Franchises, streaming and the return of the auteur." },
];
export const eraOf = (year: number): Exclude<Era, "all"> => (year < 1970 ? "classic" : year < 2000 ? "newhollywood" : "modern");
const inEra = (year: number, era: Era) => era === "all" || eraOf(year) === era;

/**
 * The bar to get in, like IMDb's vote minimum: loved by critics AND audiences.
 * Box office alone can't buy a spot.
 */
export const QUALIFY = { rt: 80, imdb: 7.5 };
export const qualifies = (m: AllTimeMovie) => m.rt >= QUALIFY.rt && m.imdb >= QUALIFY.imdb;
export const LIST_SIZE = 100;

/** Tiers: Platinum = the 10 best, Gold = 11–25. Everyone else on the list is simply "on the list". */
export type Tier = "platinum" | "gold" | null;
export const tierFor = (rank: number): Tier => (rank <= 10 ? "platinum" : rank <= 25 ? "gold" : null);

/** The ranked list (qualifying movies only), optionally for one era. */
export function rankedAllTime(era: Era = "all"): (AllTimeMovie & { score: GoatBreakdown })[] {
  return ALL_TIME_MOVIES.filter((m) => qualifies(m) && inEra(m.year, era))
    .map((m) => ({ ...m, score: goatScore(m) }))
    .sort((a, b) => b.score.total - a.score.total)
    .slice(0, LIST_SIZE);
}

// ── Roster slots ────────────────────────────────────────────────────────────

export interface Slot {
  key: string;
  label: string;
  /** Genres for a movie, "any" for FLEX, or a person: the star or the director of a movie you pick. */
  accepts: GoatGenre[] | "any" | "star" | "director";
}

export const SLOTS: Slot[] = [
  { key: "action", label: "ACTION", accepts: ["action"] },
  { key: "comedy", label: "COMEDY", accepts: ["comedy"] },
  { key: "drama", label: "DRAMA", accepts: ["drama"] },
  { key: "horror", label: "HORROR", accepts: ["horror"] },
  { key: "scifi", label: "SCI-FI", accepts: ["scifi"] },
  { key: "family", label: "FAMILY", accepts: ["family"] },
  { key: "flex1", label: "FLEX", accepts: "any" },
  { key: "flex2", label: "FLEX", accepts: "any" },
  { key: "star", label: "STAR", accepts: "star" },
  { key: "director", label: "DIRECTOR", accepts: "director" },
];

export const SLOT_HINT: Record<string, string> = {
  ...Object.fromEntries(Object.entries(GENRE_LABEL).map(([k, v]) => [k, v])),
  flex1: "Any genre",
  flex2: "Any genre",
  star: "A movie's star",
  director: "A movie's director",
};

export type Roster = Record<string, string | null>; // slot key → movie id

export const emptyRoster = (): Roster => Object.fromEntries(SLOTS.map((s) => [s.key, null]));

export function fits(m: AllTimeMovie, slot: Slot): boolean {
  if (slot.accepts === "star" || slot.accepts === "director") return false;
  return slot.accepts === "any" || m.genres.some((g) => (slot.accepts as GoatGenre[]).includes(g));
}

// ── People slots (STAR, DIRECTOR) ───────────────────────────────────────────

export type PickAs = "movie" | "star" | "director";

/** Roster value for a person: "p:star:Name" or "p:director:Name". */
export const personKey = (kind: "star" | "director", name: string) => `p:${kind}:${name}`;
export function parsePersonKey(v: string): { kind: "star" | "director"; name: string } | null {
  const m = /^p:(star|director):(.+)$/.exec(v);
  return m ? { kind: m[1] as "star" | "director", name: m[2] } : null;
}
const personOf = (m: AllTimeMovie, kind: "star" | "director") => (kind === "star" ? m.lead : m.director);

/**
 * A person's GOAT score: the average score of their movies in the pool (as lead or director),
 * plus a little for range (3 per extra movie, up to 9). Comparable to one great movie.
 */
export function personScore(kind: "star" | "director", name: string): number {
  const list = ALL_TIME_MOVIES.filter((m) => personOf(m, kind) === name);
  if (!list.length) return 0;
  const avg = list.reduce((n, m) => n + goatScore(m).total, 0) / list.length;
  return r1(avg + Math.min(9, 3 * (list.length - 1)));
}

/** Can this movie be drafted as itself, its star or its director for this roster? */
export function usableAs(m: AllTimeMovie, roster: Roster, taken: Set<string>): PickAs[] {
  const out: PickAs[] = [];
  if (!taken.has(m.id) && bestSlot(m, roster)) out.push("movie");
  for (const kind of ["star", "director"] as const) {
    if (!roster[kind] && !taken.has(personKey(kind, personOf(m, kind)))) out.push(kind);
  }
  return out;
}

export function valueOf(v: string): number {
  const p = parsePersonKey(v);
  if (p) return personScore(p.kind, p.name);
  const m = MOVIE_BY_ID.get(v);
  return m ? goatScore(m).total : 0;
}

/** Best open slot for a movie: its genre slot first, FLEX only if needed. */
export function bestSlot(m: AllTimeMovie, roster: Roster): string | null {
  const open = SLOTS.filter((s) => !roster[s.key]);
  return open.find((s) => s.accepts !== "any" && fits(m, s))?.key ?? open.find((s) => fits(m, s))?.key ?? null;
}

export function rosterTotal(roster: Roster): number {
  return r1(Object.values(roster).reduce((sum, v) => sum + (v ? valueOf(v) : 0), 0));
}

export const MOVIE_BY_ID = new Map(ALL_TIME_MOVIES.map((m) => [m.id, m]));

// ── "Drafting from" pools ───────────────────────────────────────────────────

export interface Pool {
  kind: "decade" | "studio" | "director" | "star" | "wildcard";
  label: string;
  movieIds: string[];
}

function group(kind: Pool["kind"], keyOf: (m: AllTimeMovie) => string, min: number, label: (k: string) => string): Pool[] {
  const map = new Map<string, string[]>();
  for (const m of ALL_TIME_MOVIES) {
    const k = keyOf(m);
    map.set(k, [...(map.get(k) ?? []), m.id]);
  }
  return [...map.entries()].filter(([, ids]) => ids.length >= min).map(([k, ids]) => ({ kind, label: label(k), movieIds: ids }));
}

export const POOLS: Pool[] = [
  ...group("decade", (m) => `${Math.floor(m.year / 10) * 10}`, 4, (k) => `The ${k}s`),
  ...group("studio", (m) => m.studio, 4, (k) => k),
  ...group("director", (m) => m.director, 3, (k) => `Directed by ${k}`),
  ...group("star", (m) => m.lead, 3, (k) => `Starring ${k}`),
];

export const POOL_KIND_LABEL: Record<Pool["kind"], string> = {
  decade: "Decade",
  studio: "Studio",
  director: "Director",
  star: "Star",
  wildcard: "Wildcard",
};

/** Movies in a pool that can still be drafted (as the movie, its star or its director) for this roster. */
export function playable(pool: Pool, roster: Roster, taken: Set<string>): AllTimeMovie[] {
  return pool.movieIds.map((id) => MOVIE_BY_ID.get(id)!).filter((m) => usableAs(m, roster, taken).length > 0);
}

const MAX_CHOICES = 8;

/** Random pool with at least 2 usable movies; falls back to a wildcard of everything usable. */
export function spinPool(rand: () => number, roster: Roster, taken: Set<string>, avoid?: string): Pool {
  const usable = POOLS.filter((p) => p.label !== avoid && playable(p, roster, taken).length >= 2);
  const pool: Pool = usable.length
    ? usable[Math.floor(rand() * usable.length)]
    : { kind: "wildcard", label: "Any movie", movieIds: ALL_TIME_MOVIES.map((m) => m.id) };
  // Big pools (a whole decade) are trimmed to a random handful so every spin feels different.
  const ids = playable(pool, roster, taken).map((m) => m.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return { ...pool, movieIds: ids.slice(0, MAX_CHOICES) };
}

/** Bot: usually takes the best option (movie or person), sometimes the second best. */
export function botPick(rand: () => number, pool: Pool, roster: Roster, taken: Set<string>): { movie: AllTimeMovie; as: PickAs } {
  const options = playable(pool, roster, taken)
    .flatMap((m) => usableAs(m, roster, taken).map((as) => ({ movie: m, as, v: as === "movie" ? goatScore(m).total : personScore(as, personOf(m, as)) })))
    .sort((a, b) => b.v - a.v);
  const o = options[rand() < 0.75 || options.length < 2 ? 0 : 1];
  return { movie: o.movie, as: o.as };
}

/** Roster value (what gets stored) for a pick. */
export function pickValue(m: AllTimeMovie, as: PickAs): string {
  return as === "movie" ? m.id : personKey(as, personOf(m, as));
}

// ── Seeded random (Daily challenge = same spins for everyone) ───────────────

export function seededRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  // Final avalanche, so seeds that differ by one character (yesterday vs today) start far apart.
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  h ^= h >>> 16;
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── All-time people (directors & lead actors) ──────────────────────────────

export interface RankedPerson {
  name: string;
  /** Sum of GOAT scores across their qualifying movies (co-lead roles count 60%). */
  total: number;
  movies: { id: string; title: string; year: number; score: number }[];
  /** Era by the average year of their movies on the list. */
  era: Exclude<Era, "all">;
  woman: boolean;
}

const COLEAD_SHARE = 0.6;
/** You need more than one great movie to make the people lists. */
export const MIN_PEOPLE_MOVIES = 2;

/**
 * Directors (or stars) ranked by the combined score of their qualifying movies.
 * Needs at least 2 qualifying movies (1 for the Women in Film lists, which draw on fewer titles).
 */
export function rankedAllTimePeople(kind: "director" | "actor", opts: { era?: Era; women?: boolean } = {}): RankedPerson[] {
  const by = new Map<string, { name: string; total: number; movies: RankedPerson["movies"] }>();
  const add = (name: string, m: AllTimeMovie, share: number) => {
    const score = goatScore(m).total;
    const cur = by.get(name) ?? { name, total: 0, movies: [] };
    cur.total = r1(cur.total + score * share);
    cur.movies.push({ id: m.id, title: m.title, year: m.year, score });
    by.set(name, cur);
  };
  for (const m of ALL_TIME_MOVIES.filter(qualifies)) {
    if (kind === "director") add(m.director, m, 1);
    else {
      add(m.lead, m, 1);
      if (m.colead) add(m.colead, m, COLEAD_SHARE);
    }
  }
  const min = opts.women ? 1 : MIN_PEOPLE_MOVIES;
  return [...by.values()]
    .filter((p) => p.movies.length >= min)
    .map((p) => {
      const avg = p.movies.reduce((sum, x) => sum + x.year, 0) / p.movies.length;
      return { ...p, movies: p.movies.sort((a, b) => b.score - a.score), era: eraOf(avg), woman: WOMEN.has(p.name) };
    })
    .filter((p) => (!opts.era || opts.era === "all" || p.era === opts.era) && (!opts.women || p.woman))
    .sort((a, b) => b.total - a.total || b.movies.length - a.movies.length);
}
