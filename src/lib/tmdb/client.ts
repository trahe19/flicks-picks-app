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
 * Wide (TMDB type 3), limited (type 2) or no new US theatrical release. "none" also covers
 * streaming/TV-only movies (no US theatrical date at all) and RE-RELEASES: a movie that first came
 * out anywhere (premiere, theaters, streaming, home video) two or more years before its US theatrical
 * date, like a new cut of an old film. Those aren't new releases, so they don't go in a season.
 */
export function usReleaseKind(d: TmdbMovieDetails): "wide" | "limited" | "none" {
  const us = d.release_dates?.results?.find((r) => r.iso_3166_1 === "US")?.release_dates ?? [];
  const theatrical = usTheatricalDate(d);
  if (!theatrical) return "none";
  const everywhere = (d.release_dates?.results ?? []).flatMap((r) => r.release_dates.map((x) => x.release_date?.slice(0, 10)));
  const first = [d.release_date, ...everywhere].filter((x): x is string => !!x && /^\d{4}-\d{2}-\d{2}$/.test(x)).sort()[0];
  if (first && new Date(theatrical).getTime() - new Date(first).getTime() >= 2 * 365 * 86_400_000) return "none";
  if (us.some((r) => r.type === 3)) return "wide";
  return "limited";
}

/**
 * US theatrical releases (limited + wide) in a date window, most popular first.
 * Used to build each season's draftable movie pool.
 */
export async function discoverTheatricalReleases(
  fromDate: string,
  toDate: string,
  page: number,
  /** Skip titles almost nobody has seen (used for past-year backfills). */
  minVotes = 0
): Promise<{ results: TmdbDiscoverResult[]; total_pages: number }> {
  return tmdbFetch(
    "/discover/movie",
    {
      ...(minVotes ? { "vote_count.gte": String(minVotes) } : {}),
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

/**
 * English-language movies first released in a year, most popular first. Used for older years,
 * where TMDB often has no US theatrical date on file.
 */
export async function discoverByYear(year: number, page: number, minVotes: number): Promise<{ results: TmdbDiscoverResult[]; total_pages: number }> {
  return tmdbFetch("/discover/movie", {
    primary_release_year: String(year),
    with_original_language: "en",
    "vote_count.gte": String(minVotes),
    sort_by: "popularity.desc",
    include_adult: "false",
    include_video: "false",
    page: String(page),
  });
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

export interface TmdbImage {
  file_path: string;
  width: number;
  height: number;
  vote_average: number;
  iso_639_1: string | null;
}
/** A movie's official images: backdrops (wide stills), posters and logos. Cached for a day. */
export async function getMovieImages(tmdbId: number): Promise<{ backdrops: TmdbImage[]; posters: TmdbImage[] }> {
  const url = new URL(`${BASE_URL}/movie/${tmdbId}/images`);
  url.searchParams.set("include_image_language", "en,null");
  const res = await fetch(url.toString(), { headers: getHeaders(), next: { revalidate: 86400 } });
  if (!res.ok) throw new Error(`TMDB error ${res.status}`);
  const d = (await res.json()) as { backdrops?: TmdbImage[]; posters?: TmdbImage[] };
  return { backdrops: d.backdrops ?? [], posters: d.posters ?? [] };
}
/** Images a person is tagged in (stills and backdrops from their movies), most popular first. Cached for a day. */
export async function getPersonTaggedImages(personTmdbId: number): Promise<Array<TmdbImage & { media?: { id?: number }; image_type?: string }>> {
  const out: Array<TmdbImage & { media?: { id?: number }; image_type?: string }> = [];
  for (let page = 1; page <= 3; page++) {
    const res = await fetch(`${BASE_URL}/person/${personTmdbId}/tagged_images?page=${page}`, { headers: getHeaders(), next: { revalidate: 86400 } });
    if (!res.ok) break;
    const d = (await res.json()) as { results?: Array<TmdbImage & { media?: { id?: number }; image_type?: string }>; total_pages?: number };
    out.push(...(d.results ?? []));
    if (!d.total_pages || page >= d.total_pages) break;
  }
  return out;
}
export const tmdbImageUrl = (path: string, size: "w300" | "w780" | "w1280" | "original" = "w1280") => `${IMAGE_BASE}/${size}${path}`;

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

/** Every usable YouTube trailer, best first (official trailers, then other trailers, then teasers).
 * Some trailers are age-restricted and YouTube won't play those outside YouTube, so the player
 * moves to the next one. */
export function trailerCandidates(videos: TmdbVideoResult[]): string[] {
  const yt = videos.filter((v) => v.site === "YouTube" && v.key);
  const rank = (v: TmdbVideoResult) => (v.type === "Trailer" ? 0 : v.type === "Teaser" ? 2 : 4) + (v.official ? 0 : 1);
  return [...new Set(yt.filter((v) => v.type === "Trailer" || v.type === "Teaser").sort((a, b) => rank(a) - rank(b)).map((v) => `https://www.youtube.com/embed/${v.key}`))].slice(0, 6);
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

export interface TmdbPersonSearchResult {
  id: number;
  name: string;
  profile_path: string | null;
  popularity: number;
  known_for_department: string;
  known_for?: Array<{ id: number; title?: string; name?: string; media_type: string; release_date?: string }>;
}

/** Find people by name (for search fallback and All-Time photos). Cached for a day. */
export async function searchPeople(query: string): Promise<TmdbPersonSearchResult[]> {
  const url = new URL(`${BASE_URL}/search/person`);
  url.searchParams.set("query", query);
  url.searchParams.set("include_adult", "false");
  const res = await fetch(url.toString(), { headers: getHeaders(), next: { revalidate: 86400 } });
  if (!res.ok) throw new Error(`TMDB error ${res.status}`);
  return ((await res.json()) as { results: TmdbPersonSearchResult[] }).results;
}

/** Look up a production company id by name (e.g. "A24"). Cached for a week. */
export async function searchCompanyId(name: string): Promise<number | null> {
  const url = new URL(`${BASE_URL}/search/company`);
  url.searchParams.set("query", name);
  const res = await fetch(url.toString(), { headers: getHeaders(), next: { revalidate: 604800 } });
  if (!res.ok) return null;
  const data = (await res.json()) as { results: Array<{ id: number; name: string }> };
  const exact = data.results.find((c) => c.name.toLowerCase() === name.toLowerCase());
  return (exact ?? data.results[0])?.id ?? null;
}

/** Upcoming movies from any of these companies, most anticipated first. Cached for 12 hours. */
export async function discoverUpcomingByCompanies(companyIds: number[], fromDate: string): Promise<TmdbSearchResult[]> {
  if (!companyIds.length) return [];
  const url = new URL(`${BASE_URL}/discover/movie`);
  url.searchParams.set("with_companies", companyIds.join("|"));
  url.searchParams.set("primary_release_date.gte", fromDate);
  url.searchParams.set("with_original_language", "en");
  url.searchParams.set("sort_by", "popularity.desc");
  url.searchParams.set("include_adult", "false");
  const res = await fetch(url.toString(), { headers: getHeaders(), next: { revalidate: 43200 } });
  if (!res.ok) return [];
  return ((await res.json()) as { results: TmdbSearchResult[] }).results;
}

export interface WatchProvider {
  provider_id: number;
  provider_name: string;
  logo_path: string;
  display_priority: number;
}

export interface WatchProviders {
  /** TMDB's "where to watch" page for this movie (powered by JustWatch). */
  link: string | null;
  stream: WatchProvider[];
  rent: WatchProvider[];
  buy: WatchProvider[];
}

/** US streaming / rent / buy options (data by JustWatch via TMDB). Cached for 12 hours. */
export async function getWatchProviders(tmdbId: number, region = "US"): Promise<WatchProviders> {
  const res = await fetch(`${BASE_URL}/movie/${tmdbId}/watch/providers`, { headers: getHeaders(), next: { revalidate: 43200 } });
  if (!res.ok) throw new Error(`TMDB error ${res.status}`);
  const data = (await res.json()) as {
    results: Record<string, { link?: string; flatrate?: WatchProvider[]; ads?: WatchProvider[]; free?: WatchProvider[]; rent?: WatchProvider[]; buy?: WatchProvider[] }>;
  };
  const r = data.results?.[region];
  const sort = (xs?: WatchProvider[]) => [...(xs ?? [])].sort((a, b) => a.display_priority - b.display_priority);
  return {
    link: r?.link ?? null,
    stream: sort([...(r?.flatrate ?? []), ...(r?.free ?? []), ...(r?.ads ?? [])]),
    rent: sort(r?.rent),
    buy: sort(r?.buy),
  };
}

/** Find the official YouTube trailer for any TMDB movie. */
export async function getTrailerForTmdb(tmdbId: number): Promise<string | null> {
  try {
    return findTrailerUrl(await getMovieVideos(tmdbId));
  } catch {
    return null;
  }
}

export interface TmdbRecResult {
  id: number;
  title: string;
  release_date?: string;
  poster_path: string | null;
  genre_ids: number[];
  original_language?: string;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  adult?: boolean;
}

/** TMDB's "people who liked this also liked" list for one movie (first page, ~20). */
/** Movies trending on TMDB this week (what people are looking at across the web). */
export async function getTrendingMovies(): Promise<Array<{ id: number; title: string; original_language: string; adult?: boolean; release_date?: string }>> {
  const data = await tmdbFetch<{ results: Array<{ id: number; title: string; original_language: string; adult?: boolean; release_date?: string }> }>("/trending/movie/week", { language: "en-US" });
  return data.results ?? [];
}

export async function getMovieRecommendations(tmdbId: number): Promise<TmdbRecResult[]> {
  const data = await tmdbFetch<{ results?: TmdbRecResult[] }>(`/movie/${tmdbId}/recommendations`, { language: "en-US", page: "1" });
  return data.results ?? [];
}
