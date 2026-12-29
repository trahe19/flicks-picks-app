/**
 * The three quick daily games: Frame by Frame, Movie Grid and Higher or Lower. All draw on the
 * all-time movie pool (src/content/all-time-movies.ts); each day's puzzle is the same for everyone.
 * Pure, shared by server and browser.
 */
import { ALL_TIME_MOVIES, GENRE_LABEL, type AllTimeMovie, type GoatGenre } from "@/content/all-time-movies";
import { seededRandom } from "@/utils/goat";

/** Days since 2026-01-01, for cycling through a list without repeats. */
function dayNumber(day: string): number {
  return Math.round((Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) - Date.UTC(2026, 0, 1)) / 86_400_000);
}

function shuffled<T>(list: T[], seed: string): T[] {
  const rand = seededRandom(seed);
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** A movie title plus its year, as the guess box lists them. */
export const movieLabel = (m: Pick<AllTimeMovie, "title" | "year">) => `${m.title} (${m.year})`;

/** Movies for the guess box (everything in the pool). */
export const GUESSABLE = ALL_TIME_MOVIES.map((m) => ({ id: m.id, label: movieLabel(m) }));

export const byId = new Map(ALL_TIME_MOVIES.map((m) => [m.id, m]));

// ── Frame by Frame ──────────────────────────────────────────────────────────

export const FRAMES_TRIES = 6;

/** Movies people will know from a still: big hits or acclaimed favorites. */
const knownFromAStill = (m: AllTimeMovie) => m.adj >= 150 || (m.imdb >= 8 && m.rt >= 85);
const FRAMES_POOL = shuffled(ALL_TIME_MOVIES.filter(knownFromAStill).sort((a, b) => a.id.localeCompare(b.id)), "frames-v1");

/**
 * Today's movie. Two days in three work through the curated list in a shuffled order (no repeats
 * for a long while); the third draws from the rest of the pool, which grows as the catalog does.
 */
export function framesAnswer<T extends AllTimeMovie>(day: string, pool: T[] = ALL_TIME_MOVIES as T[]): T {
  const n = dayNumber(day);
  const extras = pool.filter((m) => !byId.has(m.id) && knownFromAStill(m)).sort((a, b) => a.id.localeCompare(b.id));
  if (extras.length >= 30 && ((n % 3) + 3) % 3 === 2) return extras[Math.floor(seededRandom(`frames-extra:${day}`)() * extras.length)];
  const k = n - Math.floor(n / 3); // the curated days, counted without gaps
  const pick = FRAMES_POOL[((k % FRAMES_POOL.length) + FRAMES_POOL.length) % FRAMES_POOL.length];
  return (pool.find((m) => m.id === pick.id) ?? pick) as T;
}

/** A practice round: any well-known movie from the pool but today's. */
export function framesPractice<T extends AllTimeMovie>(seed: string, day: string, pool: T[] = ALL_TIME_MOVIES as T[]): T {
  const today = framesAnswer(day, pool).id;
  const options = pool.filter((m) => knownFromAStill(m) && m.id !== today);
  return options[Math.floor(seededRandom(seed)() * options.length)];
}

// ── Higher or Lower ─────────────────────────────────────────────────────────

export type HiloMetric = "box" | "critics";
export const HILO_LABEL: Record<HiloMetric, { name: string; more: string; less: string }> = {
  box: { name: "US box office (today's dollars)", more: "More", less: "Less" },
  critics: { name: "Rotten Tomatoes critics score", more: "Higher", less: "Lower" },
};
export const hiloValue = (m: AllTimeMovie, metric: HiloMetric) => (metric === "box" ? m.adj : m.rt);
export const hiloShow = (m: AllTimeMovie, metric: HiloMetric) =>
  metric === "box" ? (m.adj >= 1000 ? `$${(m.adj / 1000).toFixed(2)}B` : `$${m.adj}M`) : `${m.rt}%`;

export interface HiloStep {
  /** The movie you're comparing against (its number is shown). */
  a: string;
  /** The movie you guess about. */
  b: string;
  metric: HiloMetric;
}

/** A chain of comparisons: each round's second movie is the next round's first. */
export function hiloChain(seed: string, length = 60, from: GameMovie[] = ALL_TIME_MOVIES): HiloStep[] {
  const rand = seededRandom(`hilo:${seed}`);
  const pool = shuffled(
    from.filter((m) => m.adj > 0 && m.rt > 0).sort((a, b) => a.id.localeCompare(b.id)),
    `hilo-pool:${seed}`,
  );
  const steps: HiloStep[] = [];
  let a = pool[0];
  let i = 1;
  while (steps.length < length && i < pool.length) {
    const metric: HiloMetric = rand() < 0.55 ? "box" : "critics";
    // Skip near-ties: they'd be coin flips.
    let b = pool[i++];
    while (i < pool.length && Math.abs(hiloValue(b, metric) - hiloValue(a, metric)) < (metric === "box" ? 8 : 2)) b = pool[i++];
    steps.push({ a: a.id, b: b.id, metric });
    a = b;
  }
  return steps;
}

// ── Movie Grid ──────────────────────────────────────────────────────────────

/** A movie as the games see it: the curated list's fields, plus the top-billed cast when known. */
export type GameMovie = AllTimeMovie & { stars?: string[] };

export interface GridCriterion {
  key: string;
  label: string;
  test: (m: GameMovie) => boolean;
  /** Needs a number some catalog movies don't have yet (scores, box office, Oscars). */
  stat?: "rt" | "imdb" | "box" | "oscar";
}

const starsOf = (m: GameMovie) => m.stars ?? ([m.lead, m.colead].filter(Boolean) as string[]);
const DECADES = [1970, 1980, 1990, 2000, 2010, 2020];
const GENRES = Object.keys(GENRE_LABEL) as GoatGenre[];

/** Any square's rule, rebuilt from its key (so a saved grid always reads the same way). */
export function criterionFor(key: string): GridCriterion | null {
  const [kind, ...rest] = key.split(":");
  const v = rest.join(":");
  switch (kind) {
    case "dir":
      return { key, label: `Directed by ${v}`, test: (m) => m.director === v };
    case "star":
      return { key, label: `Starring ${v}`, test: (m) => starsOf(m).includes(v) };
    case "genre":
      return GENRES.includes(v as GoatGenre) ? { key, label: GENRE_LABEL[v as GoatGenre], test: (m) => m.genres.includes(v as GoatGenre) } : null;
    case "dec": {
      const d = Number(v);
      return { key, label: `Released in the ${d}s`, test: (m) => m.year >= d && m.year < d + 10 };
    }
    case "pre1970":
      return { key, label: "Released before 1970", test: (m) => m.year < 1970 };
    case "oscar":
      return { key, label: "Won an Oscar", test: (m) => m.wins > 0, stat: "oscar" };
    case "rt90":
      return { key, label: "90%+ with critics", test: (m) => m.rt >= 90, stat: "rt" };
    case "box400":
      return { key, label: "$400M+ at the US box office (today's dollars)", test: (m) => m.adj >= 400, stat: "box" };
    case "imdb8":
      return { key, label: "Rated 8+ on IMDb", test: (m) => m.imdb >= 8, stat: "imdb" };
    default:
      return null;
  }
}

/** Does the movie have the number this square needs? (Catalog movies fill in over time; -1 = not yet.) */
export function hasStat(m: GameMovie, c: GridCriterion): boolean {
  if (c.stat === "rt") return m.rt >= 0;
  if (c.stat === "imdb") return m.imdb >= 0;
  if (c.stat === "box") return m.adj > 0;
  if (c.stat === "oscar") return m.wins >= 0;
  return true;
}

function countBy(pool: GameMovie[], f: (m: GameMovie) => string[]): Map<string, number> {
  const c = new Map<string, number>();
  for (const m of pool) for (const k of new Set(f(m))) c.set(k, (c.get(k) ?? 0) + 1);
  return c;
}

export interface Grid {
  rows: GridCriterion[];
  cols: GridCriterion[];
}

/** The movies that fit a square. */
export const gridAnswers = (pool: GameMovie[], row: GridCriterion, col: GridCriterion) => pool.filter((m) => row.test(m) && col.test(m));

/**
 * A grid where every square has at least two answers. Rows are a director, a star or a genre;
 * columns a decade, a genre or a score. People need 5+ movies in the pool to make it in.
 */
export function gridFor(seed: string, pool: GameMovie[] = ALL_TIME_MOVIES): Grid {
  const rand = seededRandom(`grid:${seed}`);
  const sorted = [...pool].sort((a, b) => a.id.localeCompare(b.id));
  const directors = [...countBy(sorted, (m) => [m.director]).entries()].filter(([k, n]) => k && n >= 5).map(([k]) => k).sort();
  const stars = [...countBy(sorted, starsOf).entries()].filter(([k, n]) => k && n >= 5).map(([k]) => k).sort();
  const rows = [...directors.map((d) => `dir:${d}`), ...stars.map((s) => `star:${s}`), ...GENRES.map((g) => `genre:${g}`)].map((k) => criterionFor(k)!);
  const cols = [...DECADES.map((d) => `dec:${d}`), "pre1970", ...GENRES.map((g) => `genre:${g}`), "oscar", "rt90", "box400", "imdb8"].map((k) => criterionFor(k)!);
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];
  const kind = (c: GridCriterion) => (c.key === "pre1970" ? "dec" : c.key.split(":")[0]);
  // Which movies fit each rule, worked out once (thousands of grids get tried).
  const fits = new Map<string, Set<string>>();
  const fitsOf = (c: GridCriterion) => {
    let f = fits.get(c.key);
    if (!f) fits.set(c.key, (f = new Set(sorted.filter(c.test).map((m) => m.id))));
    return f;
  };
  const enough = (a: GridCriterion, b: GridCriterion) => {
    const [x, y] = [fitsOf(a), fitsOf(b)].sort((p, q) => p.size - q.size);
    let n = 0;
    for (const id of x) if (y.has(id) && ++n >= 2) return true;
    return false;
  };
  for (let attempt = 0; attempt < 6000; attempt++) {
    const r: GridCriterion[] = [];
    while (r.length < 3) {
      const c = pick(rows);
      // Mix the kinds of rows (not three directors), never repeat one, at most one genre.
      if (r.some((x) => x.key === c.key) || r.filter((x) => kind(x) === kind(c)).length >= (kind(c) === "genre" ? 1 : 2)) continue;
      r.push(c);
    }
    const cs: GridCriterion[] = [];
    let guard = 0;
    while (cs.length < 3 && guard++ < 200) {
      const c = pick(cols);
      if (cs.some((x) => x.key === c.key) || r.some((x) => x.key === c.key)) continue;
      if ((kind(c) === "dec" || kind(c) === "genre") && cs.some((x) => kind(x) === kind(c))) continue;
      cs.push(c);
    }
    if (cs.length < 3) continue;
    if (r.every((row) => cs.every((col) => enough(row, col)))) return { rows: r, cols: cs };
  }
  return gridFromKeys(["genre:action", "genre:comedy", "genre:drama"], ["dec:1990", "dec:2000", "dec:2010"]);
}

/** A saved grid (keys) back into its rules. */
export function gridFromKeys(rowKeys: string[], colKeys: string[]): Grid {
  return { rows: rowKeys.map((k) => criterionFor(k)!).filter(Boolean), cols: colKeys.map((k) => criterionFor(k)!).filter(Boolean) };
}

export const GRID_GUESSES = 9;
