/** The Movies browser: every catalog movie, filterable by year and genre. SERVER-ONLY. */
import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { POOL_LANGUAGE_FILTER, US_UPCOMING_FILTER } from "@/services/movie.service";
import { CATALOG_OLDEST_YEAR } from "@/services/catalog.service";

export const BROWSE_PAGE_SIZE = 48;

export const GENRES = [
  "Action", "Adventure", "Animation", "Comedy", "Crime", "Documentary", "Drama", "Family", "Fantasy",
  "History", "Horror", "Music", "Mystery", "Romance", "Science Fiction", "Thriller", "War", "Western",
];

export const SORTS = {
  points: { label: "FlicksPoints", column: "fantasy_points", ascending: false },
  popular: { label: "Most popular", column: "popularity", ascending: false },
  newest: { label: "Newest", column: "release_date", ascending: false },
  oldest: { label: "Oldest", column: "release_date", ascending: true },
  az: { label: "A–Z", column: "title", ascending: true },
  imdb: { label: "IMDb rating", column: "imdb_rating", ascending: false },
  rt: { label: "Rotten Tomatoes", column: "rt_score", ascending: false },
  meta: { label: "Metacritic", column: "meta_score", ascending: false },
  boxoffice: { label: "US box office", column: "box_office_usd", ascending: false },
} as const;
/** Sorts that come from a movie's review/box office stats. */
const STAT_SORTS = new Set(["imdb", "rt", "meta", "boxoffice"]);
const statLabel = (sort: string, v: number) =>
  sort === "imdb" ? `${v.toFixed(1)} IMDb` : sort === "rt" ? `${v}% RT` : sort === "meta" ? `${v} Metacritic` : v >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : `$${Math.round(v / 1e6)}M`;
export type BrowseSort = keyof typeof SORTS;

export interface BrowseFilters {
  year?: number;
  genre?: string;
  sort: BrowseSort;
  q?: string;
  page: number;
  released?: boolean;
  /** Coming soon: not out yet, soonest first. */
  soon?: boolean;
}

export interface BrowseMovie {
  id: string;
  title: string;
  poster_url: string | null;
  release_date: string | null;
  genres: string[];
  /** The value it's sorted by, for stat sorts (e.g. "8.1 IMDb"). */
  stat?: string;
}

/** Movies ranked by a review score or box office (movies without that stat are left out). */
async function browseByStat(f: BrowseFilters): Promise<{ movies: BrowseMovie[]; total: number }> {
  const sort = SORTS[f.sort];
  const today = new Date().toISOString().slice(0, 10);
  let q = createAdminClient()
    .from("movie_stats")
    .select(`${sort.column}, movies!inner(id, title, poster_url, release_date, genres, original_language)`, { count: "exact" })
    .not(sort.column, "is", null)
    .eq("movies.original_language", "en")
    .not("movies.poster_url", "is", null)
    .lte("movies.release_date", today);
  if (sort.column === "box_office_usd") q = q.gt("box_office_usd", 0);
  if (f.year) q = q.gte("movies.release_date", `${f.year}-01-01`).lte("movies.release_date", `${f.year}-12-31`);
  if (f.genre && GENRES.includes(f.genre)) q = q.contains("movies.genres", [f.genre]);
  if (f.q?.trim()) q = q.ilike("movies.title", `%${f.q.trim().slice(0, 80)}%`);
  const from = (f.page - 1) * BROWSE_PAGE_SIZE;
  const { data, count } = await q.order(sort.column, { ascending: false }).order("movie_id").range(from, from + BROWSE_PAGE_SIZE - 1);
  type R = Record<string, unknown> & { movies: BrowseMovie };
  return {
    movies: ((data ?? []) as unknown as R[]).map((r) => ({ ...r.movies, stat: statLabel(f.sort, Number(r[sort.column])) })),
    total: count ?? 0,
  };
}

export async function browseMovies(f: BrowseFilters): Promise<{ movies: BrowseMovie[]; total: number }> {
  if (STAT_SORTS.has(f.sort) && !f.soon) return browseByStat(f);
  const admin = createAdminClient();
  const sort = SORTS[f.sort] ?? SORTS.points;
  let q = admin
    .from("movies")
    .select("id, title, poster_url, release_date, genres", { count: "exact" })
    .or(POOL_LANGUAGE_FILTER)
    .not("poster_url", "is", null)
    .not("release_date", "is", null)
    .gte("release_date", `${CATALOG_OLDEST_YEAR}-01-01`);
  if (f.year) q = q.gte("release_date", `${f.year}-01-01`).lte("release_date", `${f.year}-12-31`);
  if (f.genre && GENRES.includes(f.genre)) q = q.contains("genres", [f.genre]);
  if (f.q?.trim()) q = q.ilike("title", `%${f.q.trim().slice(0, 80)}%`);
  const today = new Date().toISOString().slice(0, 10);
  if (f.released) q = q.lte("release_date", today);
  if (f.soon) q = q.gt("release_date", today).or(US_UPCOMING_FILTER);
  const from = (f.page - 1) * BROWSE_PAGE_SIZE;
  // Coming soon has no points yet: soonest first by default.
  const order = f.soon && (f.sort === "points" || f.sort === "popular") ? { column: "release_date", ascending: true } : sort;
  const { data, count } = await q
    .order(order.column, { ascending: order.ascending, nullsFirst: false })
    .order("popularity", { ascending: false })
    .order("id")
    .range(from, from + BROWSE_PAGE_SIZE - 1);
  return { movies: (data ?? []) as BrowseMovie[], total: count ?? 0 };
}

export interface ScorerRow {
  id: string;
  title: string;
  poster_url: string | null;
  release_date: string | null;
  fantasy_points: number;
}

/** A year's highest-scoring movies by FlicksPoints. */
export async function getTopScorers(year: number, limit = 25): Promise<ScorerRow[]> {
  const { data } = await createAdminClient()
    .from("movies")
    .select("id, title, poster_url, release_date, fantasy_points")
    .or(POOL_LANGUAGE_FILTER)
    .not("fantasy_points", "is", null)
    .gte("release_date", `${year}-01-01`)
    .lte("release_date", `${year}-12-31`)
    .lte("release_date", new Date().toISOString().slice(0, 10))
    .order("fantasy_points", { ascending: false })
    .limit(limit);
  return ((data ?? []) as ScorerRow[]).map((r) => ({ ...r, fantasy_points: Number(r.fantasy_points) }));
}

/** Years that have scored movies, newest first. */
export const scoredYears = unstable_cache(
  async (): Promise<number[]> => {
    const today = new Date().toISOString().slice(0, 10);
    // Newest first, so the latest season is always in the (row-capped) result.
    const { data } = await createAdminClient().from("movies").select("release_year").not("fantasy_points", "is", null).lte("release_date", today).order("release_year", { ascending: false }).limit(20000);
    return [...new Set((data ?? []).map((r) => r.release_year).filter((y): y is number => !!y))].sort((a, b) => b - a);
  },
  ["scored-years-v3"],
  { revalidate: 3600 }
);

/** One backdrop per genre (its most popular released movie) for the Browse by genre tiles. */
export const genreCovers = unstable_cache(
  async (): Promise<Record<string, string | null>> => {
    const admin = createAdminClient();
    const today = new Date().toISOString().slice(0, 10);
    const entries = await Promise.all(
      GENRES.map(async (g) => {
        const { data } = await admin
          .from("movies")
          .select("backdrop_url")
          .or(POOL_LANGUAGE_FILTER)
          .contains("genres", [g])
          .not("backdrop_url", "is", null)
          .lte("release_date", today)
          .gte("release_date", "2015-01-01")
          .order("popularity", { ascending: false })
          .limit(1);
        return [g, data?.[0]?.backdrop_url ?? null] as const;
      })
    );
    return Object.fromEntries(entries);
  },
  ["genre-covers-v1"],
  { revalidate: 6 * 3600 }
);
