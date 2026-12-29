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
export function hiloChain(seed: string, length = 60, from: AllTimeMovie[] = ALL_TIME_MOVIES): HiloStep[] {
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

export interface GridCriterion {
  key: string;
  label: string;
  test: (m: AllTimeMovie) => boolean;
}

const stars = (m: AllTimeMovie) => [m.lead, m.colead].filter(Boolean) as string[];
function countBy(f: (m: AllTimeMovie) => string[]): Map<string, number> {
  const c = new Map<string, number>();
  for (const m of ALL_TIME_MOVIES) for (const k of f(m)) c.set(k, (c.get(k) ?? 0) + 1);
  return c;
}

/** People and studios with enough movies in the pool to make a fair square. */
const DIRECTORS = [...countBy((m) => [m.director]).entries()].filter(([, n]) => n >= 4).map(([k]) => k).sort();
const STARS = [...countBy(stars).entries()].filter(([, n]) => n >= 4).map(([k]) => k).sort();
const STUDIOS = [...countBy((m) => [m.studio]).entries()].filter(([, n]) => n >= 8).map(([k]) => k).sort();
const DECADES = [1970, 1980, 1990, 2000, 2010, 2020];

/** The "who/where" side of the grid (rows). */
function rowCriteria(): GridCriterion[] {
  return [
    ...DIRECTORS.map((d) => ({ key: `dir:${d}`, label: `Directed by ${d}`, test: (m: AllTimeMovie) => m.director === d })),
    ...STARS.map((s) => ({ key: `star:${s}`, label: `Starring ${s}`, test: (m: AllTimeMovie) => stars(m).includes(s) })),
    ...STUDIOS.map((s) => ({ key: `studio:${s}`, label: `From ${s}`, test: (m: AllTimeMovie) => m.studio === s })),
    ...(Object.keys(GENRE_LABEL) as GoatGenre[]).map((g) => ({ key: `genre:${g}`, label: GENRE_LABEL[g], test: (m: AllTimeMovie) => m.genres.includes(g) })),
  ];
}

/** The "what/when" side (columns). */
function colCriteria(): GridCriterion[] {
  return [
    ...DECADES.map((d) => ({ key: `dec:${d}`, label: `Released in the ${d}s`, test: (m: AllTimeMovie) => m.year >= d && m.year < d + 10 })),
    { key: "pre1970", label: "Released before 1970", test: (m) => m.year < 1970 },
    ...(Object.keys(GENRE_LABEL) as GoatGenre[]).map((g) => ({ key: `genre:${g}`, label: GENRE_LABEL[g], test: (m: AllTimeMovie) => m.genres.includes(g) })),
    { key: "oscar", label: "Won an Oscar", test: (m) => m.wins > 0 },
    { key: "bp", label: "Won Best Picture", test: (m) => m.bp },
    { key: "rt90", label: "90%+ with critics", test: (m) => m.rt >= 90 },
    { key: "box400", label: "$400M+ at the US box office (today's dollars)", test: (m) => m.adj >= 400 },
    { key: "imdb8", label: "Rated 8+ on IMDb", test: (m) => m.imdb >= 8 },
  ];
}

export interface Grid {
  rows: GridCriterion[];
  cols: GridCriterion[];
}

/** The movies that fit a square. */
export const gridAnswers = (row: GridCriterion, col: GridCriterion) => ALL_TIME_MOVIES.filter((m) => row.test(m) && col.test(m));

/** A grid where every square has at least two answers (built the same way for everyone each day). */
export function gridFor(seed: string): Grid {
  const rand = seededRandom(`grid:${seed}`);
  const rows = rowCriteria();
  const cols = colCriteria();
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];
  for (let attempt = 0; attempt < 4000; attempt++) {
    const r: GridCriterion[] = [];
    while (r.length < 3) {
      const c = pick(rows);
      // Mix the kinds of rows (not three directors), and never repeat one.
      if (r.some((x) => x.key === c.key) || r.filter((x) => x.key.split(":")[0] === c.key.split(":")[0]).length >= 2) continue;
      r.push(c);
    }
    const cs: GridCriterion[] = [];
    let guard = 0;
    while (cs.length < 3 && guard++ < 200) {
      const c = pick(cols);
      const kind = c.key.split(":")[0];
      if (cs.some((x) => x.key === c.key) || r.some((x) => x.key === c.key)) continue;
      // At most one decade, one genre column, and a genre row can't meet a genre column of the same genre.
      if ((kind === "dec" || c.key === "pre1970") && cs.some((x) => x.key.startsWith("dec") || x.key === "pre1970")) continue;
      if (kind === "genre" && cs.some((x) => x.key.startsWith("genre"))) continue;
      cs.push(c);
    }
    if (cs.length < 3) continue;
    if (r.every((row) => cs.every((col) => gridAnswers(row, col).length >= 2))) return { rows: r, cols: cs };
  }
  // Fallback that always works.
  const g = (k: GoatGenre) => rows.find((x) => x.key === `genre:${k}`)!;
  return { rows: [g("action"), g("comedy"), g("drama")], cols: cols.filter((c) => ["dec:1990", "dec:2000", "oscar"].includes(c.key)) };
}

/** Grid criteria travel to the browser as keys; rebuild them there. */
export function gridFromKeys(rowKeys: string[], colKeys: string[]): Grid {
  const all = [...rowCriteria(), ...colCriteria()];
  const find = (k: string) => all.find((c) => c.key === k)!;
  return { rows: rowKeys.map(find), cols: colKeys.map(find) };
}

export const GRID_GUESSES = 9;
