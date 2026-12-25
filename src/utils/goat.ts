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
  /** Category slots (decade, Oscar winner, studio…): which movies fit. */
  test?: (m: AllTimeMovie) => boolean;
  /** Shown in an empty slot. */
  hint?: string;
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

// ── Daily layouts: a different set of categories every day ──────────────────

const cat = (key: string, label: string, hint: string, test: (m: AllTimeMovie) => boolean): Slot => ({ key, label, hint, accepts: "any", test });
const genreSlot = (g: GoatGenre, label: string): Slot => ({ key: g, label, accepts: [g], hint: GENRE_LABEL[g] });
const words = (t: string) => t.replace(/[:–-]/g, " ").split(/\s+/).filter(Boolean);

/** Every category a slot can be. Keys stay short (they're stored with Daily results). */
export const CATEGORY_GROUPS: Record<string, Slot[]> = {
  genre: [
    genreSlot("action", "ACTION"),
    genreSlot("comedy", "COMEDY"),
    genreSlot("drama", "DRAMA"),
    genreSlot("horror", "HORROR"),
    genreSlot("scifi", "SCI-FI"),
    genreSlot("family", "FAMILY"),
    cat("laughs", "LAUGHS", "Comedy or family", (m) => m.genres.includes("comedy") || m.genres.includes("family")),
    cat("thrill", "THRILLS", "Action or horror", (m) => m.genres.includes("action") || m.genres.includes("horror")),
  ],
  era: [
    cat("d1970", "70s", "Came out in the 1970s", (m) => m.year >= 1970 && m.year < 1980),
    cat("d1980", "80s", "Came out in the 1980s", (m) => m.year >= 1980 && m.year < 1990),
    cat("d1990", "90s", "Came out in the 1990s", (m) => m.year >= 1990 && m.year < 2000),
    cat("d2000", "2000s", "Came out 2000–2009", (m) => m.year >= 2000 && m.year < 2010),
    cat("d2010", "2010s", "Came out 2010–2019", (m) => m.year >= 2010 && m.year < 2020),
    cat("d2020", "2020s", "Came out 2020 or later", (m) => m.year >= 2020),
    cat("old", "CLASSIC", "Before 1970", (m) => m.year < 1970),
    cat("y2k", "NEW CENT.", "2000 or later", (m) => m.year >= 2000),
    cat("pre90", "OLD SCHOOL", "Before 1990", (m) => m.year < 1990),
  ],
  prestige: [
    cat("bp", "BEST PIC", "Won Best Picture", (m) => m.bp),
    cat("oscar", "OSCAR", "Won at least one Oscar", (m) => m.wins >= 1),
    cat("oscar3", "3+ OSCARS", "Won 3 or more Oscars", (m) => m.wins >= 3),
    cat("snub", "SNUBBED", "90%+ on RT, no Oscars", (m) => m.wins === 0 && m.rt >= 90),
    cat("rt95", "95% RT", "95%+ with critics", (m) => m.rt >= 95),
    cat("imdb85", "IMDB 8.5", "8.5+ on IMDb", (m) => m.imdb >= 8.5),
    cat("crowd", "FAN FAV", "IMDb 8+ but under 90% RT", (m) => m.imdb >= 8 && m.rt < 90),
  ],
  money: [
    cat("smash", "SMASH HIT", "$600M+ (today's dollars)", (m) => m.adj >= 600),
    cat("sleeper", "SLEEPER", "Under $100M (today's dollars)", (m) => m.adj < 100),
    cat("mid", "SOLID HIT", "$150M–$400M (today's dollars)", (m) => m.adj >= 150 && m.adj <= 400),
  ],
  studio: [
    cat("wb", "WARNER", "Warner Bros.", (m) => m.studio === "Warner Bros."),
    cat("para", "PARAMOUNT", "Paramount", (m) => m.studio === "Paramount"),
    cat("disney", "DISNEY", "Disney or Pixar", (m) => m.studio === "Disney" || m.studio === "Pixar"),
    cat("uni", "UNIVERSAL", "Universal", (m) => m.studio === "Universal"),
    cat("fox", "FOX", "20th Century Fox", (m) => m.studio === "20th Century Fox"),
  ],
  fun: [
    cat("oneword", "ONE WORD", "One-word title", (m) => words(m.title).length === 1),
    cat("the", "THE ___", "Title starts with \"The\"", (m) => m.title.startsWith("The ")),
    cat("franch", "FRANCHISE", "A sequel or series entry", (m) => /\d|:|–/.test(m.title)),
    cat("duo", "TWO-HANDER", "Two big stars share it", (m) => !!m.colead),
    cat("long", "LONG TITLE", "Title of 4+ words", (m) => words(m.title).length >= 4),
  ],
};
// Categories built from the movie list itself, so every movie added brings new ones with it:
// a director or star with 4+ movies gets a slot ("SPIELBERG"), and so does a genre in a decade
// with 8+ ("80s ACTION").
const shortHash = (str: string) => {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = (Math.imul(h, 33) ^ str.charCodeAt(i)) >>> 0;
  return h.toString(36).slice(0, 7);
};
const lastName = (n: string) => {
  if (n.includes(" & ") || n.endsWith("Brothers") || n.startsWith("The ")) return n.toUpperCase();
  const parts = n.split(" ").filter((w) => !/^(Jr\.?|Sr\.?|II|III)$/.test(w));
  return parts.slice(-1)[0].toUpperCase();
};
function peopleCategories(): Slot[] {
  const counts = new Map<string, { kind: "dir" | "star"; n: number }>();
  for (const m of ALL_TIME_MOVIES) {
    counts.set(`dir|${m.director}`, { kind: "dir", n: (counts.get(`dir|${m.director}`)?.n ?? 0) + 1 });
    counts.set(`star|${m.lead}`, { kind: "star", n: (counts.get(`star|${m.lead}`)?.n ?? 0) + 1 });
  }
  return [...counts.entries()]
    .filter(([, v]) => v.n >= 4)
    .map(([k, v]) => {
      const name = k.split("|")[1];
      return v.kind === "dir"
        ? cat(`d${shortHash(name)}`, lastName(name), `Directed by ${name}`, (m) => m.director === name)
        : cat(`s${shortHash(name)}`, lastName(name), `Starring ${name}`, (m) => m.lead === name || m.colead === name);
    });
}
function comboCategories(): Slot[] {
  const out: Slot[] = [];
  for (const g of ["action", "comedy", "drama", "horror", "scifi", "family"] as GoatGenre[]) {
    for (const d of [1970, 1980, 1990, 2000, 2010, 2020]) {
      const test = (m: AllTimeMovie) => m.genres.includes(g) && m.year >= d && m.year < d + 10;
      if (ALL_TIME_MOVIES.filter(test).length >= 8) {
        out.push(cat(`${g.slice(0, 3)}${d}`, `${d >= 2000 ? d : String(d).slice(2)}s ${GENRE_LABEL[g].split(" /")[0].toUpperCase()}`, `${GENRE_LABEL[g]} from the ${d}s`, test));
      }
    }
  }
  return out;
}
CATEGORY_GROUPS.person = peopleCategories();
CATEGORY_GROUPS.combo = comboCategories();

const FLEX: Slot = { key: "flex", label: "FLEX", accepts: "any", hint: "Any movie" };
const STAR: Slot = { key: "star", label: "STAR", accepts: "star", hint: "A movie's star" };
const DIRECTOR: Slot = { key: "director", label: "DIRECTOR", accepts: "director", hint: "A movie's director" };

const ALL_SLOTS = new Map<string, Slot>([...SLOTS, ...Object.values(CATEGORY_GROUPS).flat(), FLEX].map((s) => [s.key, s]));
/** A slot by key (today's layout, or an older one stored with a result). */
export const slotOf = (key: string): Slot | undefined => ALL_SLOTS.get(key);
export const slotLabel = (key: string) => slotOf(key)?.label ?? key.toUpperCase();

/** This week's spotlight: a director, star, studio or decade-genre that shows up in every Daily. */
export function weeklySpotlight(day: string): Slot {
  const d = new Date(`${day}T12:00:00Z`);
  const monday = new Date(d);
  monday.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  const pool = [...CATEGORY_GROUPS.person, ...CATEGORY_GROUPS.combo, ...CATEGORY_GROUPS.studio];
  return pool[Math.floor(seededRandom(`flickspicks-spotlight-${monday.toISOString().slice(0, 10)}`)() * pool.length)];
}

function shuffled<T>(xs: T[], rand: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * A draft team: 6 genre spots (picked from the 6 genres plus LAUGHS and THRILLS), two FLEX spots,
 * a STAR and a DIRECTOR. The spins (decades, studios, directors, stars, themes) are where the
 * variety comes from; roster spots stay genres so the team always reads like a movie lineup.
 */
export function randomLayout(rand: () => number): Slot[] {
  const genres = shuffled(CATEGORY_GROUPS.genre, rand).slice(0, 6);
  // Keep the usual genre order so rosters read the same way every game.
  const order = CATEGORY_GROUPS.genre.map((g) => g.key);
  genres.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  const flex = SLOTS.filter((x) => x.key === "flex1" || x.key === "flex2");
  return [...genres, ...flex, STAR, DIRECTOR];
}

/** Today's Daily team layout (same for everyone). */
export function dailyLayout(day: string): Slot[] {
  return randomLayout(seededRandom(`flickspicks-goat-layout-${day}`));
}

export const SLOT_HINT: Record<string, string> = {
  ...Object.fromEntries(Object.entries(GENRE_LABEL).map(([k, v]) => [k, v])),
  flex1: "Any genre",
  flex2: "Any genre",
  star: "A movie's star",
  director: "A movie's director",
};

export type Roster = Record<string, string | null>; // slot key → movie id

export const emptyRoster = (slots: Slot[] = SLOTS): Roster => Object.fromEntries(slots.map((s) => [s.key, null]));
/** The slots a roster was built with (its keys, in order). */
export const slotsOf = (roster: Roster): Slot[] => Object.keys(roster).map((k) => slotOf(k)).filter((s): s is Slot => !!s);
export const hintFor = (s: Slot) => s.hint ?? SLOT_HINT[s.key] ?? s.label;

export function fits(m: AllTimeMovie, slot: Slot): boolean {
  if (slot.accepts === "star" || slot.accepts === "director") return false;
  if (slot.test) return slot.test(m);
  return slot.accepts === "any" || m.genres.some((g) => (slot.accepts as GoatGenre[]).includes(g));
}

const fitCount = new Map<string, number>();
/** How many movies fit a slot (rarer slots get filled first). */
const rarity = (s: Slot) => {
  if (!fitCount.has(s.key)) fitCount.set(s.key, ALL_TIME_MOVIES.filter((m) => fits(m, s)).length);
  return fitCount.get(s.key)!;
};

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

/** Best open slot for a movie: the hardest-to-fill category it fits, FLEX only if needed. */
export function bestSlot(m: AllTimeMovie, roster: Roster): string | null {
  const open = slotsOf(roster).filter((s) => !roster[s.key]);
  const specific = open.filter((s) => (s.test || Array.isArray(s.accepts)) && fits(m, s)).sort((a, b) => rarity(a) - rarity(b));
  return specific[0]?.key ?? open.find((s) => s.accepts === "any" && !s.test && fits(m, s))?.key ?? null;
}

export function rosterTotal(roster: Roster): number {
  return r1(Object.values(roster).reduce((sum, v) => sum + (v ? valueOf(v) : 0), 0));
}

export const MOVIE_BY_ID = new Map(ALL_TIME_MOVIES.map((m) => [m.id, m]));

// ── "Drafting from" pools ───────────────────────────────────────────────────

export interface Pool {
  kind: "decade" | "studio" | "director" | "star" | "wildcard" | "genre" | "theme";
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

const theme = (kind: Pool["kind"], label: string, test: (m: AllTimeMovie) => boolean): Pool => ({ kind, label, movieIds: ALL_TIME_MOVIES.filter(test).map((m) => m.id) });
const DECADE_NAME = (y: number) => (y >= 2000 ? `${y}s` : `${String(y).slice(2)}s`);

export const POOLS: Pool[] = [
  ...group("decade", (m) => `${Math.floor(m.year / 10) * 10}`, 4, (k) => `The ${k}s`),
  ...group("studio", (m) => m.studio, 4, (k) => k),
  ...group("director", (m) => m.director, 3, (k) => `Directed by ${k}`),
  ...group("star", (m) => m.lead, 3, (k) => `Starring ${k}`),
  // Genre in a decade: "80s Action", "2000s Sci-Fi"…
  ...(["action", "comedy", "drama", "horror", "scifi", "family"] as GoatGenre[]).flatMap((g) =>
    group("genre", (m) => (m.genres.includes(g) ? `${Math.floor(m.year / 10) * 10}` : "-"), 4, (k) => (k === "-" ? "" : `${DECADE_NAME(Number(k))} ${GENRE_LABEL[g].split(" /")[0]}`)).filter((p) => p.label),
  ),
  ...(["action", "comedy", "drama", "horror", "scifi", "family"] as GoatGenre[]).map((g) => theme("genre", `All-time ${GENRE_LABEL[g]}`, (m) => m.genres.includes(g))),
  theme("theme", "Best Picture winners", (m) => m.bp),
  theme("theme", "Oscar sweepers (3+ wins)", (m) => m.wins >= 3),
  theme("theme", "Box office giants", (m) => m.adj >= 600),
  theme("theme", "Sleeper hits", (m) => m.adj < 120),
  theme("theme", "Critics' darlings (95%+)", (m) => m.rt >= 95),
  theme("theme", "Fan favorites (IMDb 8.5+)", (m) => m.imdb >= 8.5),
  theme("theme", "Snubbed by the Oscars", (m) => m.wins === 0 && m.rt >= 90),
  theme("theme", "Sequels and franchises", (m) => /\d|:|–/.test(m.title)),
  theme("theme", "One-word titles", (m) => words(m.title).length === 1),
  theme("theme", "Two-star movies", (m) => !!m.colead),
  theme("theme", "Before you were born (pre-1980)", (m) => m.year < 1980),
  theme("theme", "This century", (m) => m.year >= 2000),
  // Single years, studio eras, genre mash-ups, title letters and more, so spins rarely repeat.
  ...group("theme", (m) => String(m.year), 4, (k) => `Released in ${k}`),
  ...group("studio", (m) => `${m.studio}|${Math.floor(m.year / 10) * 10}`, 4, (k) => `${k.split("|")[0]} in the ${DECADE_NAME(Number(k.split("|")[1]))}`),
  ...group("theme", (m) => (/^[a-z]/i.test(m.title.replace(/^(the|a|an) /i, "")) ? m.title.replace(/^(the|a|an) /i, "")[0].toUpperCase() : "#"), 5, (k) => (k === "#" ? "Titles starting with a number" : `Titles starting with "${k}"`)),
  ...(
    [
      ["action", "comedy", "Action comedies"], ["action", "scifi", "Sci-fi action"], ["drama", "horror", "Psychological thrillers"],
      ["comedy", "drama", "Dramedies"], ["scifi", "horror", "Sci-fi horror"], ["family", "comedy", "Family comedies"],
      ["action", "drama", "Action dramas"], ["scifi", "drama", "Sci-fi dramas"], ["family", "scifi", "Animated adventures"],
    ] as Array<[GoatGenre, GoatGenre, string]>
  ).map(([a, b, label]) => theme("genre", label, (m) => m.genres.includes(a) && m.genres.includes(b))),
  ...(["action", "comedy", "drama", "horror", "scifi", "family"] as GoatGenre[]).flatMap((g) => [
    theme("genre", `${GENRE_LABEL[g].split(" /")[0]} before 1990`, (m) => m.genres.includes(g) && m.year < 1990),
    theme("genre", `${GENRE_LABEL[g].split(" /")[0]} since 2010`, (m) => m.genres.includes(g) && m.year >= 2010),
    theme("genre", `Hidden-gem ${GENRE_LABEL[g].split(" /")[0].toLowerCase()}`, (m) => m.genres.includes(g) && m.adj < 150),
    theme("genre", `Crowd-pleasing ${GENRE_LABEL[g].split(" /")[0].toLowerCase()}`, (m) => m.genres.includes(g) && m.imdb >= 7.8),
  ]),
  theme("theme", "Rotten with critics, loved by fans", (m) => m.rt < 70 && m.imdb >= 7.3),
  theme("theme", "Critics loved it more than fans", (m) => m.rt >= 90 && m.imdb < 7.4),
  theme("theme", "Oscar winners that didn't win Best Picture", (m) => m.wins >= 1 && !m.bp),
  theme("theme", "Exactly one Oscar", (m) => m.wins === 1),
  theme("theme", "Mid-budget hits ($150M–$400M today)", (m) => m.adj >= 150 && m.adj <= 400),
  theme("theme", "Billion-dollar-today blockbusters", (m) => m.adj >= 1000),
  theme("theme", "IMDb 7s (solid, not legendary)", (m) => m.imdb >= 7 && m.imdb < 8),
  theme("theme", "Movies with a number in the title", (m) => /\d/.test(m.title)),
  theme("theme", "Long titles (4+ words)", (m) => words(m.title).length >= 4),
  theme("theme", "Titles with a colon", (m) => m.title.includes(":")),
  theme("theme", "The 70s and 80s", (m) => m.year >= 1970 && m.year < 1990),
  theme("theme", "The 90s and 2000s", (m) => m.year >= 1990 && m.year < 2010),
  theme("theme", "Starring a woman", (m) => WOMEN.has(m.lead)),
  theme("theme", "Directed by a first-time pick", (m) => ALL_TIME_MOVIES.filter((x) => x.director === m.director).length === 1),
  theme("theme", "Stars with only one movie here", (m) => ALL_TIME_MOVIES.filter((x) => x.lead === m.lead).length === 1),
].filter((p) => p.movieIds.length >= 4);

export const POOL_KIND_LABEL: Record<Pool["kind"], string> = {
  decade: "Decade",
  studio: "Studio",
  director: "Director",
  star: "Star",
  wildcard: "Wildcard",
  genre: "Genre",
  theme: "Theme",
};

/** Movies in a pool that can still be drafted (as the movie, its star or its director) for this roster. */
export function playable(pool: Pool, roster: Roster, taken: Set<string>): AllTimeMovie[] {
  return pool.movieIds.map((id) => MOVIE_BY_ID.get(id)!).filter((m) => usableAs(m, roster, taken).length > 0);
}

const MAX_CHOICES = 6;

// ── Keeping spins tricky ────────────────────────────────────────────────────
// Most spins lean niche: the all-time heavyweights (and their big-name stars and directors) show
// up rarely, so a great team takes real movie knowledge, not just grabbing the obvious pick.
const quantile = (xs: number[], q: number) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length * q)] ?? Infinity;
let eliteCache: { movie: number; person: number } | null = null;
function eliteBar() {
  if (!eliteCache) {
    const people = [...new Set(ALL_TIME_MOVIES.flatMap((m) => [personKey("star", m.lead), personKey("director", m.director)]))].map(valueOf);
    eliteCache = { movie: quantile(ALL_TIME_MOVIES.map((m) => goatScore(m).total), 0.8), person: quantile(people, 0.85) };
  }
  return eliteCache;
}
/** A heavyweight: a top-20% movie, or a movie whose star or director is a top-15% name. */
function isElite(m: AllTimeMovie): boolean {
  const bar = eliteBar();
  return goatScore(m).total >= bar.movie || personScore("star", m.lead) >= bar.person || personScore("director", m.director) >= bar.person;
}
const PRESTIGE = /Best Picture|Oscar sweepers|Box office giants|Critics' darlings|Fan favorites|All-time/;
/** How often a pool comes up: prestige lists and big-name directors/stars come up less. */
function poolWeight(p: Pool): number {
  if (PRESTIGE.test(p.label)) return 0.3;
  if (p.kind === "star" || p.kind === "director") {
    const name = p.label.replace(/^(Starring|Directed by) /, "");
    return personScore(p.kind === "star" ? "star" : "director", name) >= eliteBar().person ? 0.35 : 1.2;
  }
  return 1;
}

/** The most points any single pick from this spin could add (used for accuracy). */
export function bestOption(pool: Pool, roster: Roster, taken: Set<string>): number {
  let best = 0;
  for (const m of playable(pool, roster, taken)) {
    for (const as of usableAs(m, roster, taken)) best = Math.max(best, as === "movie" ? goatScore(m).total : personScore(as, personOf(m, as)));
  }
  return r1(best);
}

// ── Not seeing the same thing twice ─────────────────────────────────────────
// Practice games (not the Daily, which is the same for everyone) remember the spins and movies you've
// been shown lately, across games, and steer away from them.
let memory: { pools: Set<string>; movies: Set<string> } | null = null;
/** Turn on "recently seen" steering for this game (null for the Daily and live duels). */
export function setSpinMemory(m: { pools: string[]; movies: string[] } | null) {
  memory = m ? { pools: new Set(m.pools), movies: new Set(m.movies) } : null;
}

/** Random pool with at least 2 usable movies; falls back to a wildcard of everything usable. */
export function spinPool(rand: () => number, roster: Roster, taken: Set<string>, avoid?: string | string[]): Pool {
  const skip = new Set(typeof avoid === "string" ? [avoid] : avoid ?? []);
  let usable = POOLS.filter((p) => !skip.has(p.label) && playable(p, roster, taken).length >= 2);
  // Skip spins you've seen lately, as long as plenty of others are left.
  if (memory) {
    const fresh = usable.filter((p) => !memory!.pools.has(p.label));
    if (fresh.length >= 8) usable = fresh;
  }
  if (!usable.length) usable = POOLS.filter((p) => playable(p, roster, taken).length >= 2);
  let pool: Pool = { kind: "wildcard", label: "Any movie", movieIds: ALL_TIME_MOVIES.map((m) => m.id) };
  if (usable.length) {
    const total = usable.reduce((n, p) => n + poolWeight(p), 0);
    let r = rand() * total;
    pool = usable.find((p) => (r -= poolWeight(p)) <= 0) ?? usable[usable.length - 1];
  }
  // Big pools (a whole decade) are trimmed to a random handful so every spin feels different.
  let ids = playable(pool, roster, taken).map((m) => m.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  // Movies you haven't been offered lately go first.
  if (memory) ids = [...ids.filter((id) => !memory!.movies.has(id)), ...ids.filter((id) => memory!.movies.has(id))];
  // About 2 spins in 3 are "deep cuts": at most one heavyweight (often none) among the choices.
  if (rand() < 0.65) {
    const elite = ids.filter((id) => isElite(MOVIE_BY_ID.get(id)!));
    const rest = ids.filter((id) => !isElite(MOVIE_BY_ID.get(id)!));
    if (rest.length >= 3) {
      const keep = rand() < 0.5 ? elite.slice(0, 1) : [];
      const mixed = [...rest.slice(0, MAX_CHOICES - keep.length), ...keep];
      for (let i = mixed.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
      }
      return { ...pool, movieIds: mixed };
    }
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
