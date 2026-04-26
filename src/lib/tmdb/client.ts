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

async function tmdbFetch<T>(path: string, params?: Record<string, string>): Promise<T> {
  const url = new URL(`${BASE_URL}${path}`);
  if (params) {
    Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  }
  const res = await fetch(url.toString(), {
    headers: getHeaders(),
    next: { revalidate: 3600 },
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

export async function getMovieDetails(tmdbId: number): Promise<TmdbMovieDetails> {
  return tmdbFetch<TmdbMovieDetails>(`/movie/${tmdbId}`);
}

export async function getMovieVideos(tmdbId: number): Promise<TmdbVideoResult[]> {
  const data = await tmdbFetch<{ results: TmdbVideoResult[] }>(`/movie/${tmdbId}/videos`);
  return data.results;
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
}

export interface TmdbVideoResult {
  id: string;
  key: string;
  name: string;
  site: string;
  type: string;
  official: boolean;
}
