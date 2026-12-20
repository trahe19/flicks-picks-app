// TMDB API v3 — server-side only. Used solely for enriching the movies table.
// Never called from browser/client components.

import type { TmdbSearchResult } from "@/types/movie";

const BASE_URL = "https://api.themoviedb.org/3";
const IMAGE_BASE = "https://image.tmdb.org/t/p";

function getHeaders() {
  return {
    Authorization: `Bearer ${process.env.TMDB_TOKEN}`,
    accept: "application/json",
  };
}

async function tmdbFetch<T>(
  path: string,
  params?: Record<string, string>,
  opts: { fresh?: boolean } = {}
): Promise<T> {
  const url = new URL(`${BASE_URL}${path}`);
  if (params) {
    Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  }
  const res = await fetch(url.toString(), {
    headers: getHeaders(),
    ...(opts.fresh ? { cache: "no-store" as const } : { next: { revalidate: 3600 } }),
  });
  if (!res.ok) {
    throw new Error(`TMDB error ${res.status}: ${await res.text()}`);
  }
  return res.json() as Promise<T>;
}

export function tmdbPosterUrl(posterPath: string, size: "w185" | "w342" | "w500" | "original" = "w500"): string {
  return `${IMAGE_BASE}/${size}${posterPath}`;
}

export async function searchMovies(query: string, year?: number): Promise<TmdbSearchResult[]> {
  const params: Record<string, string> = { query };
  if (year) params["year"] = String(year);

  const data = await tmdbFetch<{ results: TmdbSearchResult[] }>("/search/movie", params);
  return data.results;
}

export async function getMovieDetails(tmdbId: number, fresh = false): Promise<TmdbMovieDetails> {
  return tmdbFetch<TmdbMovieDetails>(`/movie/${tmdbId}`, { append_to_response: "release_dates,credits" }, { fresh });
}

/**
 * The movie's US theatrical opening (YYYY-MM-DD): the earliest wide (type 3)
 * release, else the earliest limited (type 2) one. TMDB's plain release_date is
 * the first release anywhere (often a festival premiere), which would put a
 * movie in the wrong month. Null when there's no US theatrical date.
 */
export function usTheatricalDate(d: TmdbMovieDetails): string | null {
  const us = d.release_dates?.results?.find((r) => r.iso_3166_1 === "US")?.release_dates ?? [];
  const pick = (type: number) =>
    us
      .filter((r) => r.type === type && r.release_date)
      .map((r) => r.release_date.slice(0, 10))
      .sort()[0] ?? null;
  return pick(3) ?? pick(2);
}

/**
 * US theatrical releases (limited + wide) in a date window, most popular first.
 * Used to build each season's draftable movie pool.
 */
export async function discoverTheatricalReleases(
  fromDate: string,
  toDate: string,
  page: number
): Promise<{ results: TmdbDiscoverResult[]; total_pages: number }> {
  return tmdbFetch(
    "/discover/movie",
    {
      region: "US",
      "release_date.gte": fromDate,
      "release_date.lte": toDate,
      with_release_type: "2|3",
      // FlicksPicks is Hollywood / US domestic: English-language releases only.
      with_original_language: "en",
      sort_by: "popularity.desc",
      include_adult: "false",
      include_video: "false",
      language: "en-US",
      page: String(page),
    },
    { fresh: true }
  );
}

let genreCache: Map<number, string> | null = null;

export async function getGenreMap(): Promise<Map<number, string>> {
  if (genreCache) return genreCache;
  const data = await tmdbFetch<{ genres: Array<{ id: number; name: string }> }>("/genre/movie/list", {
    language: "en-US",
  });
  genreCache = new Map(data.genres.map((g) => [g.id, g.name]));
  return genreCache;
}

export async function getMovieVideos(tmdbId: number): Promise<TmdbVideoResult[]> {
  const data = await tmdbFetch<{ results: TmdbVideoResult[] }>(`/movie/${tmdbId}/videos`);
  return data.results;
}

/** Cast + crew. Cached for a day: credits rarely change and this runs on public pages. */
export async function getMovieCredits(tmdbId: number): Promise<TmdbCredits> {
  const url = `${BASE_URL}/movie/${tmdbId}/credits?language=en-US`;
  const res = await fetch(url, { headers: getHeaders(), next: { revalidate: 86400 } });
  if (!res.ok) throw new Error(`TMDB error ${res.status}`);
  return res.json() as Promise<TmdbCredits>;
}

export function tmdbProfileUrl(profilePath: string, size: "w185" | "h632" = "w185"): string {
  return `${IMAGE_BASE}/${size}${profilePath}`;
}

export function findTrailerUrl(videos: TmdbVideoResult[]): string | null {
  const trailer = videos.find(
    (v) => v.site === "YouTube" && v.type === "Trailer" && v.official
  ) ?? videos.find(
    (v) => v.site === "YouTube" && v.type === "Trailer"
  );
  return trailer ? `https://www.youtube.com/embed/${trailer.key}` : null;
}

// ── TMDB response shapes ────────────────────────────────────────────────────

export interface TmdbMovieDetails {
  id: number;
  title: string;
  overview: string;
  release_date: string;
  poster_path: string | null;
  backdrop_path: string | null;
  genres: Array<{ id: number; name: string }>;
  runtime: number | null;
  budget: number;
  revenue: number;
  imdb_id: string | null;
  popularity?: number;
  vote_average?: number;
  vote_count?: number;
  original_language?: string;
  production_companies?: Array<{ id: number; name: string; origin_country: string }>;
  release_dates?: { results: Array<{ iso_3166_1: string; release_dates: Array<{ type: number; release_date: string }> }> };
  credits?: {
    cast: Array<{ id: number; name: string; order: number; profile_path: string | null; popularity?: number }>;
    crew: Array<{ id: number; name: string; job: string; profile_path: string | null; popularity?: number }>;
  };
}

export interface TmdbDiscoverResult {
  id: number;
  title: string;
  release_date: string;
  poster_path: string | null;
  backdrop_path: string | null;
  overview: string;
  genre_ids: number[];
  popularity: number;
  original_language?: string;
}

export interface TmdbCredits {
  cast: Array<{
    id: number;
    name: string;
    character: string;
    profile_path: string | null;
    order: number;
  }>;
  crew: Array<{
    id: number;
    name: string;
    job: string;
    profile_path: string | null;
  }>;
}

export interface TmdbVideoResult {
  id: string;
  key: string;
  name: string;
  site: string;
  type: string;
  official: boolean;
}

// ── People (actor / director pages) ─────────────────────────────────────────

export interface TmdbPerson {
  id: number;
  name: string;
  biography: string;
  birthday: string | null;
  deathday: string | null;
  place_of_birth: string | null;
  known_for_department: string;
  profile_path: string | null;
}

export interface TmdbPersonMovieCredit {
  id: number;
  title: string;
  release_date?: string;
  poster_path: string | null;
  vote_average: number;
  vote_count: number;
  popularity: number;
  character?: string;
  job?: string;
  order?: number;
}

/** Bio + basics for a person. Cached for a day. */
export async function getPersonDetails(tmdbId: number): Promise<TmdbPerson> {
  const res = await fetch(`${BASE_URL}/person/${tmdbId}?language=en-US`, { headers: getHeaders(), next: { revalidate: 86400 } });
  if (!res.ok) throw new Error(`TMDB error ${res.status}`);
  return res.json() as Promise<TmdbPerson>;
}

/** Every movie a person acted in or worked on. Cached for a day. */
export async function getPersonMovieCredits(tmdbId: number): Promise<{ cast: TmdbPersonMovieCredit[]; crew: TmdbPersonMovieCredit[] }> {
  const res = await fetch(`${BASE_URL}/person/${tmdbId}/movie_credits?language=en-US`, { headers: getHeaders(), next: { revalidate: 86400 } });
  if (!res.ok) throw new Error(`TMDB error ${res.status}`);
  return res.json();
}
