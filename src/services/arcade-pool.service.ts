/**
 * The movie pool for Frame by Frame and Higher or Lower: the curated all-time list plus every
 * movie in our catalog that has enough data (US box office, critics and IMDb scores, a director
 * and a star). The catalog grows every day, so the games do too. Rebuilt once a day.
 * SERVER-ONLY.
 */
import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { ALL_TIME_MOVIES, type AllTimeMovie, type GoatGenre } from "@/content/all-time-movies";
import { getAllTimeLookup } from "@/services/all-time.service";
import { toTodaysDollars } from "@/utils/inflation";
import { movieLabel } from "@/utils/daily-games";

export interface ArcadeMovie extends AllTimeMovie {
  tmdbId: number | null;
  poster: string | null;
}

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

async function catalogExtras(): Promise<ArcadeMovie[]> {
  const admin = createAdminClient();
  // Movies with real US box office and both scores.
  type StatRow = { movie_id: string; box_office_usd: number | null; rt_score: number | null; imdb_rating: number | null };
  const stats: StatRow[] = [];
  for (let from = 0; from < 20_000; from += 1000) {
    const { data } = await admin
      .from("movie_stats")
      .select("movie_id, box_office_usd, rt_score, imdb_rating")
      .gte("box_office_usd", 5_000_000)
      .not("rt_score", "is", null)
      .not("imdb_rating", "is", null)
      .range(from, from + 999);
    stats.push(...((data ?? []) as StatRow[]));
    if (!data || data.length < 1000) break;
  }
  if (!stats.length) return [];
  const ids = stats.map((s) => s.movie_id);
  type MovieRow = { id: string; tmdb_id: number | null; title: string; release_year: number | null; genres: string[] | null; poster_url: string | null; original_language: string | null };
  const movies = new Map<string, MovieRow>();
  for (const part of chunks(ids, 300)) {
    const { data } = await admin.from("movies").select("id, tmdb_id, title, release_year, genres, poster_url, original_language").in("id", part);
    for (const m of (data ?? []) as MovieRow[]) if (m.original_language === "en" && m.release_year) movies.set(m.id, m);
  }
  // Director and the two top-billed stars.
  type Credit = { movie_id: string; person_id: string; role: string; billing: number };
  const credits: Credit[] = [];
  for (const part of chunks([...movies.keys()], 300)) {
    const { data } = await admin.from("movie_credits").select("movie_id, person_id, role, billing").in("movie_id", part).lte("billing", 1);
    credits.push(...((data ?? []) as Credit[]));
  }
  const names = new Map<string, string>();
  for (const part of chunks([...new Set(credits.map((c) => c.person_id))], 300)) {
    const { data } = await admin.from("people").select("id, name").in("id", part);
    for (const p of data ?? []) names.set(p.id, p.name);
  }
  const byMovie = new Map<string, { director?: string; lead?: string; colead?: string }>();
  for (const c of credits) {
    const e = byMovie.get(c.movie_id) ?? {};
    const name = names.get(c.person_id);
    if (!name) continue;
    if (c.role === "director") e.director ??= name;
    else if (c.billing === 0) e.lead = name;
    else if (c.billing === 1) e.colead = name;
    byMovie.set(c.movie_id, e);
  }
  const out: ArcadeMovie[] = [];
  for (const s of stats) {
    const m = movies.get(s.movie_id);
    const who = byMovie.get(s.movie_id);
    if (!m || !who?.director || !who.lead) continue;
    const genres = [...new Set((m.genres ?? []).map((g) => GENRE_MAP[g]).filter(Boolean))] as GoatGenre[];
    out.push({
      id: `db-${m.tmdb_id ?? m.id}`,
      title: m.title,
      year: m.release_year!,
      genres: genres.length ? genres : ["drama"],
      studio: "",
      director: who.director,
      lead: who.lead,
      colead: who.colead,
      adj: Math.round((toTodaysDollars(s.box_office_usd, m.release_year) ?? 0) / 1_000_000),
      rt: Math.round(s.rt_score!),
      imdb: Number(s.imdb_rating),
      // Oscar counts aren't in the catalog: these movies stay out of Oscar-based questions.
      wins: 0,
      bp: false,
      tmdbId: m.tmdb_id,
      poster: m.poster_url,
    });
  }
  return out;
}

async function buildPool(): Promise<ArcadeMovie[]> {
  const lookup = await getAllTimeLookup().catch(() => ({}) as Awaited<ReturnType<typeof getAllTimeLookup>>);
  const curated: ArcadeMovie[] = ALL_TIME_MOVIES.map((m) => ({ ...m, tmdbId: lookup[m.id]?.tmdbId ?? null, poster: lookup[m.id]?.poster ?? null }));
  const known = new Set(curated.flatMap((m) => [`${plain(m.title)}|${m.year}`, `${plain(m.title)}|${m.year - 1}`, `${plain(m.title)}|${m.year + 1}`]));
  const knownTmdb = new Set(curated.map((m) => m.tmdbId).filter(Boolean));
  const extras = (await catalogExtras().catch(() => [])).filter((m) => !knownTmdb.has(m.tmdbId) && !known.has(`${plain(m.title)}|${m.year}`) && m.adj >= 10);
  return [...curated, ...extras];
}

const savedPool = unstable_cache(buildPool, ["arcade-pool-v1"], { revalidate: 86400 });

/** Today's pool (curated first, then the catalog's movies, oldest data first). */
export async function getArcadePool(): Promise<ArcadeMovie[]> {
  const pool = await savedPool().catch(() => null);
  return pool?.length ? pool : buildPool();
}

/** For the guess box: every movie in the pool as id + "Title (Year)". */
export async function getGuessList(): Promise<Array<[string, string]>> {
  return (await getArcadePool()).map((m) => [m.id, movieLabel(m)]);
}
