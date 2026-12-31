/**
 * The movie pool for the quick dailies: the curated all-time list plus the catalog's most popular
 * English-language movies that have a director and a star on file (box office, scores and Oscar
 * wins come along once the daily jobs have loaded them; -1 means not yet). The catalog grows every
 * day, so the games do too. Built once per Eastern day.
 * SERVER-ONLY.
 */
import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { ALL_TIME_MOVIES, type GoatGenre } from "@/content/all-time-movies";
import { getAllTimeLookup } from "@/services/all-time.service";
import { toTodaysDollars } from "@/utils/inflation";
import { movieLabel, type GameMovie } from "@/utils/daily-games";
import { easternDay } from "@/utils/streak";

export interface ArcadeMovie extends GameMovie {
  tmdbId: number | null;
  poster: string | null;
}

/** Catalog movies beyond the curated list (most popular first). Keeps the cached pool under ~1.5MB. */
const MAX_EXTRAS = 5000;

const GENRE_MAP: Record<string, GoatGenre> = {
  Action: "action", Adventure: "action", War: "action", Western: "action",
  Comedy: "comedy",
  Drama: "drama", Romance: "drama", History: "drama", Music: "drama", Crime: "drama",
  Horror: "horror", Thriller: "horror", Mystery: "horror",
  "Science Fiction": "scifi", Fantasy: "scifi",
  Animation: "family", Family: "family",
};

const plain = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const chunks = <T,>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

type MovieRow = { id: string; tmdb_id: number | null; title: string; release_year: number | null; genres: string[] | null; poster_url: string | null };
type Who = { director?: string; cast: Array<[number, string]> };

async function buildPool(): Promise<ArcadeMovie[]> {
  const admin = createAdminClient();
  const today = new Date().toISOString().slice(0, 10);
  const lookup = await getAllTimeLookup().catch(() => ({}) as Awaited<ReturnType<typeof getAllTimeLookup>>);
  const curatedTmdb = new Set(ALL_TIME_MOVIES.map((m) => lookup[m.id]?.tmdbId).filter((x): x is number => !!x));

  // Catalog movies with cast and director loaded, most popular first.
  const catalog: MovieRow[] = [];
  for (let from = 0; catalog.length < MAX_EXTRAS + curatedTmdb.size && from < 20_000; from += 1000) {
    const { data } = await admin
      .from("movies")
      .select("id, tmdb_id, title, release_year, genres, poster_url")
      .eq("original_language", "en")
      .not("credits_checked_at", "is", null)
      .not("release_year", "is", null)
      .lte("release_date", today)
      .order("popularity", { ascending: false })
      .range(from, from + 999);
    catalog.push(...((data ?? []) as MovieRow[]));
    if (!data || data.length < 1000) break;
  }
  // Curated movies that are also in the catalog get its fuller cast list.
  const curatedRows = catalog.filter((m) => m.tmdb_id && curatedTmdb.has(m.tmdb_id));
  const extrasRows = catalog.filter((m) => !m.tmdb_id || !curatedTmdb.has(m.tmdb_id));
  const ids = catalog.map((m) => m.id);

  const who = new Map<string, Who>();
  const personIds = new Set<string>();
  const credits: Array<{ movie_id: string; person_id: string; role: string; billing: number }> = [];
  const stats = new Map<string, { box: number | null; rt: number | null; imdb: number | null }>();
  const oscars = new Map<string, number>();
  await Promise.all(
    chunks(ids, 300).map(async (part) => {
      const [c, s, a] = await Promise.all([
        admin.from("movie_credits").select("movie_id, person_id, role, billing").in("movie_id", part).lte("billing", 2),
        admin.from("movie_stats").select("movie_id, box_office_usd, rt_score, imdb_rating").in("movie_id", part),
        admin.from("movie_awards").select("movie_id, oscar_wins").in("movie_id", part),
      ]);
      for (const r of c.data ?? []) {
        credits.push(r);
        personIds.add(r.person_id);
      }
      for (const r of s.data ?? []) stats.set(r.movie_id, { box: r.box_office_usd, rt: r.rt_score, imdb: r.imdb_rating });
      for (const r of a.data ?? []) oscars.set(r.movie_id, r.oscar_wins);
    }),
  );
  const names = new Map<string, string>();
  await Promise.all(
    chunks([...personIds], 300).map(async (part) => {
      const { data } = await admin.from("people").select("id, name").in("id", part);
      for (const p of data ?? []) names.set(p.id, p.name);
    }),
  );
  for (const c of credits) {
    const name = names.get(c.person_id);
    if (!name) continue;
    const w = who.get(c.movie_id) ?? { cast: [] };
    if (c.role === "director") w.director ??= name;
    else w.cast.push([c.billing, name]);
    who.set(c.movie_id, w);
  }
  const castOf = (id: string) => (who.get(id)?.cast ?? []).sort((a, b) => a[0] - b[0]).map(([, n]) => n);

  // Curated: hand-checked numbers, plus the catalog's top-billed cast.
  const curatedCast = new Map(curatedRows.map((r) => [r.tmdb_id!, castOf(r.id)]));
  const curated: ArcadeMovie[] = ALL_TIME_MOVIES.map((m) => {
    const tmdbId = lookup[m.id]?.tmdbId ?? null;
    const extra = tmdbId ? curatedCast.get(tmdbId) ?? [] : [];
    return { ...m, stars: [...new Set([m.lead, m.colead, ...extra].filter(Boolean) as string[])], tmdbId, poster: lookup[m.id]?.poster ?? null };
  });
  const known = new Set(curated.map((m) => `${plain(m.title)}|${m.year}`));

  const extras: ArcadeMovie[] = [];
  for (const m of extrasRows) {
    if (extras.length >= MAX_EXTRAS) break;
    const w = who.get(m.id);
    const cast = castOf(m.id);
    if (!w?.director || !cast.length || known.has(`${plain(m.title)}|${m.release_year}`)) continue;
    const s = stats.get(m.id);
    const genres = [...new Set((m.genres ?? []).map((g) => GENRE_MAP[g]).filter(Boolean))] as GoatGenre[];
    const box = s?.box ? Math.round((toTodaysDollars(s.box, m.release_year) ?? 0) / 1_000_000) : 0;
    extras.push({
      id: `db-${m.tmdb_id ?? m.id}`,
      title: m.title,
      year: m.release_year!,
      genres: genres.length ? genres : ["drama"],
      studio: "",
      director: w.director,
      lead: cast[0],
      colead: cast[1],
      stars: cast,
      adj: box,
      rt: s?.rt ?? -1,
      imdb: s?.imdb ?? -1,
      wins: s ? oscars.get(m.id) ?? 0 : -1,
      bp: false,
      tmdbId: m.tmdb_id,
      poster: m.poster_url,
    });
  }
  return [...curated, ...extras];
}

/**
 * The pool is saved in pieces: Next's cache won't keep anything over 2 MB, and once the catalog
 * had enough cast lists the whole pool (~6,000 movies) crossed that, so it silently stopped being
 * cached and every Arcade page and guess rebuilt it from dozens of database queries.
 */
const PART = 1500;
const CACHE = { revalidate: 172800 };
async function cachedPool(day: string): Promise<ArcadeMovie[]> {
  let built: Promise<ArcadeMovie[]> | null = null;
  const build = () => (built ??= buildPool());
  const parts = await unstable_cache(async () => Math.max(1, Math.ceil((await build()).length / PART)), ["arcade-pool-parts-v3", day], CACHE)();
  const chunks = await Promise.all(
    Array.from({ length: parts }, (_, i) => unstable_cache(async () => (await build()).slice(i * PART, (i + 1) * PART), ["arcade-pool-part-v3", day, String(i)], CACHE)()),
  );
  return chunks.flat();
}

/** Kept in memory too, so a warm server answers instantly. */
const inMemory = new Map<string, Promise<ArcadeMovie[]>>();

/** Today's pool. The same all day (keyed by the Eastern date), rebuilt each morning. */
export async function getArcadePool(): Promise<ArcadeMovie[]> {
  const day = easternDay();
  let p = inMemory.get(day);
  if (!p) {
    p = cachedPool(day)
      .catch(() => [] as ArcadeMovie[])
      .then((pool) => (pool.length ? pool : buildPool()));
    inMemory.clear();
    inMemory.set(day, p);
    p.catch(() => inMemory.delete(day));
  }
  return p;
}

/** For the guess box: every movie in the pool as id + "Title (Year)". */
export async function getGuessList(): Promise<Array<[string, string]>> {
  return (await getArcadePool()).map((m) => [m.id, movieLabel(m)]);
}

/**
 * Each day's puzzle, saved the first time anyone opens it, so everyone gets the same one all day
 * (and on a second visit) even though the pool grows. Falls back to building it if saving fails.
 */
export async function dailyPuzzle<T>(game: string, day: string, build: () => Promise<T>, ok: (p: T) => boolean = () => true): Promise<T> {
  const admin = createAdminClient();
  try {
    const { data } = await admin.from("arcade_daily" as never).select("puzzle").eq("game", game).eq("day", day).maybeSingle();
    if (data) return (data as { puzzle: T }).puzzle;
    const puzzle = await build();
    if (!ok(puzzle)) return puzzle; // e.g. stills didn't load: try again on the next visit
    await admin.from("arcade_daily" as never).upsert({ game, day, puzzle } as never, { onConflict: "game,day", ignoreDuplicates: true });
    // Two first visitors at once: everyone keeps whichever was saved first.
    const { data: saved } = await admin.from("arcade_daily" as never).select("puzzle").eq("game", game).eq("day", day).maybeSingle();
    return saved ? (saved as { puzzle: T }).puzzle : puzzle;
  } catch {
    return build();
  }
}
