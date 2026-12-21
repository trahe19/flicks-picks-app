/** The Movies browser: every catalog movie, filterable by year and genre. SERVER-ONLY. */
import { createAdminClient } from "@/lib/supabase/admin";
import { POOL_LANGUAGE_FILTER } from "@/services/movie.service";

export const BROWSE_PAGE_SIZE = 48;

export const GENRES = [
  "Action", "Adventure", "Animation", "Comedy", "Crime", "Documentary", "Drama", "Family", "Fantasy",
  "History", "Horror", "Music", "Mystery", "Romance", "Science Fiction", "Thriller", "War", "Western",
];

export const SORTS = {
  popular: { label: "Most popular", column: "popularity", ascending: false },
  newest: { label: "Newest", column: "release_date", ascending: false },
  oldest: { label: "Oldest", column: "release_date", ascending: true },
  az: { label: "A–Z", column: "title", ascending: true },
} as const;
export type BrowseSort = keyof typeof SORTS;

export interface BrowseFilters {
  year?: number;
  genre?: string;
  sort: BrowseSort;
  q?: string;
  page: number;
  released?: boolean;
}

export interface BrowseMovie {
  id: string;
  title: string;
  poster_url: string | null;
  release_date: string | null;
  genres: string[];
}

export async function browseMovies(f: BrowseFilters): Promise<{ movies: BrowseMovie[]; total: number }> {
  const admin = createAdminClient();
  const sort = SORTS[f.sort] ?? SORTS.popular;
  let q = admin
    .from("movies")
    .select("id, title, poster_url, release_date, genres", { count: "exact" })
    .or(POOL_LANGUAGE_FILTER)
    .not("poster_url", "is", null)
    .not("release_date", "is", null)
    .gte("release_date", "2015-01-01");
  if (f.year) q = q.gte("release_date", `${f.year}-01-01`).lte("release_date", `${f.year}-12-31`);
  if (f.genre && GENRES.includes(f.genre)) q = q.contains("genres", [f.genre]);
  if (f.q?.trim()) q = q.ilike("title", `%${f.q.trim().slice(0, 80)}%`);
  if (f.released) q = q.lte("release_date", new Date().toISOString().slice(0, 10));
  const from = (f.page - 1) * BROWSE_PAGE_SIZE;
  const { data, count } = await q
    .order(sort.column, { ascending: sort.ascending, nullsFirst: false })
    .order("id")
    .range(from, from + BROWSE_PAGE_SIZE - 1);
  return { movies: (data ?? []) as BrowseMovie[], total: count ?? 0 };
}
