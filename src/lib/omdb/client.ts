// OMDB API — server-side only. Used for ratings and awards enrichment.

import type { OmdbResult } from "@/types/movie";

const BASE_URL = "https://www.omdbapi.com";

async function omdbFetch(
  params: Record<string, string>,
  fresh = false
): Promise<OmdbResult & { Response: string; Error?: string }> {
  const url = new URL(BASE_URL);
  url.searchParams.set("apikey", process.env.OMDB_API_KEY!);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));

  const res = await fetch(url.toString(), fresh ? { cache: "no-store" } : { next: { revalidate: 3600 } });
  if (!res.ok) {
    throw new Error(`OMDB error ${res.status}`);
  }
  return res.json();
}

export async function getMovieByImdbId(imdbId: string, fresh = false): Promise<OmdbResult | null> {
  const data = await omdbFetch({ i: imdbId, plot: "short" }, fresh);
  if (data.Response === "False") {
    // Out of daily lookups (or a key problem): fail loudly so empty stats aren't saved for a
    // movie that does have them. "Not found" is a real answer, so that one returns null.
    if (/limit|api key/i.test(data.Error ?? "")) throw new Error(`OMDB: ${data.Error}`);
    return null;
  }
  return data;
}

export async function searchMovieByTitle(title: string, year?: number): Promise<OmdbResult | null> {
  const params: Record<string, string> = { t: title, type: "movie" };
  if (year) params["y"] = String(year);
  const data = await omdbFetch(params);
  if (data.Response === "False") return null;
  return data;
}

/** Parses "$123,456,789" → 123456789 */
export function parseBoxOffice(value: string | undefined): number | null {
  if (!value || value === "N/A") return null;
  const num = parseInt(value.replace(/[$,]/g, ""), 10);
  return isNaN(num) ? null : num;
}

/** Parses "3 wins & 12 nominations" → { wins: 3, nominations: 12 } */
export function parseAwards(awards: string | undefined): { wins: number; nominations: number } {
  if (!awards || awards === "N/A") return { wins: 0, nominations: 0 };
  const wins = parseInt(awards.match(/(\d+)\s+win/i)?.[1] ?? "0", 10);
  const nominations = parseInt(awards.match(/(\d+)\s+nomination/i)?.[1] ?? "0", 10);
  return { wins, nominations };
}

/**
 * Oscar / Golden Globe counts from OMDB's awards line, e.g.
 * "Won 2 Oscars. 45 wins & 120 nominations total" or "Nominated for 3 Oscars."
 * OMDB never lists Oscar nominations for a movie that won, so admins can
 * correct counts on /admin/awards (manual rows are never overwritten).
 */
export function parseMajorAwards(awards: string | undefined): {
  oscar_wins: number;
  oscar_nominations: number;
  globe_wins: number;
} {
  if (!awards || awards === "N/A") return { oscar_wins: 0, oscar_nominations: 0, globe_wins: 0 };
  const oscarWins = parseInt(awards.match(/Won\s+(\d+)\s+Oscars?/i)?.[1] ?? "0", 10);
  const oscarNoms = parseInt(awards.match(/Nominated for\s+(\d+)\s+Oscars?/i)?.[1] ?? "0", 10);
  const globeWins = parseInt(awards.match(/Won\s+(\d+)\s+Golden Globes?/i)?.[1] ?? "0", 10);
  return { oscar_wins: oscarWins, oscar_nominations: Math.max(oscarNoms, oscarWins), globe_wins: globeWins };
}

/** Extracts Rotten Tomatoes score from OMDB ratings array. */
export function extractRtScore(ratings: OmdbResult["Ratings"]): number | null {
  const rt = ratings.find((r) => r.Source === "Rotten Tomatoes");
  if (!rt) return null;
  const pct = parseInt(rt.Value, 10);
  return isNaN(pct) ? null : pct;
}

/** Extracts the Metacritic score (0–100) from OMDB data. */
export function extractMetaScore(movie: OmdbResult): number | null {
  const n = parseInt(movie.Metascore ?? "", 10);
  return isNaN(n) ? null : n;
}

/** Extracts the IMDb rating (0–10) from OMDB data. */
export function extractImdbRating(movie: OmdbResult): number | null {
  const n = parseFloat(movie.imdbRating ?? "");
  return isNaN(n) ? null : n;
}
