import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK_SUPPORTING_DATA } from "@/lib/flags";
import {
  findTrailerUrl,
  trailerCandidates,
  getMovieCredits,
  getMovieDetails,
  getMovieVideos,
  tmdbProfileUrl,
} from "@/lib/tmdb/client";
import { getMovieWithStats } from "./movie.service";
import type { Movie, MovieWithStats } from "@/types";

/**
 * Public movie info for the homepage hover cards and the /movies/[id] page.
 *
 * Cast and trailers aren't stored in the database, so they come from TMDB
 * at request time (cached by Next's fetch cache — credits for a day, videos
 * for an hour). Every TMDB call is optional: if it fails or TMDB_TOKEN is
 * missing, the page still renders without that section.
 */

export interface CastMember {
  /** TMDB person id, used to link to /talent/<id>. */
  tmdbId: number;
  name: string;
  character: string;
  photoUrl: string | null;
}

export interface MovieCredits {
  cast: CastMember[];
  directors: string[];
  directorPeople: { tmdbId: number; name: string }[];
}

export interface MovieDetail {
  movie: MovieWithStats;
  /** Position among upcoming releases by TMDB popularity (1 = most anticipated). null once released. */
  anticipationRank: number | null;
  trailerUrl: string | null;
  trailerUrls: string[];
  credits: MovieCredits;
  /** Production companies, lead first. */
  studios: string[];
}

const NO_CREDITS: MovieCredits = { cast: [], directors: [], directorPeople: [] };

export async function getCredits(tmdbId: number | null, castLimit = 12): Promise<MovieCredits> {
  if (!tmdbId || USE_MOCK_SUPPORTING_DATA || !process.env.TMDB_TOKEN) return NO_CREDITS;
  try {
    const credits = await getMovieCredits(tmdbId);
    return {
      cast: [...credits.cast]
        .sort((a, b) => a.order - b.order)
        .slice(0, castLimit)
        .map((c) => ({
          tmdbId: c.id,
          name: c.name,
          character: c.character,
          photoUrl: c.profile_path ? tmdbProfileUrl(c.profile_path) : null,
        })),
      directors: credits.crew.filter((c) => c.job === "Director").map((c) => c.name),
      directorPeople: credits.crew.filter((c) => c.job === "Director").map((c) => ({ tmdbId: c.id, name: c.name })),
    };
  } catch {
    return NO_CREDITS;
  }
}

/** The trailer plus back-ups, for when YouTube won't play one here (age-restricted). */
export async function getTrailerUrls(movie: Movie): Promise<string[]> {
  const saved = movie.trailer_url ? [movie.trailer_url] : [];
  if (!movie.tmdb_id || USE_MOCK_SUPPORTING_DATA || !process.env.TMDB_TOKEN) return saved;
  try {
    return [...new Set([...saved, ...trailerCandidates(await getMovieVideos(movie.tmdb_id))])];
  } catch {
    return saved;
  }
}

export async function getTrailerUrl(movie: Movie): Promise<string | null> {
  if (movie.trailer_url) return movie.trailer_url;
  if (!movie.tmdb_id || USE_MOCK_SUPPORTING_DATA || !process.env.TMDB_TOKEN) return null;
  try {
    return findTrailerUrl(await getMovieVideos(movie.tmdb_id));
  } catch {
    return null;
  }
}

async function getStudios(movie: Movie): Promise<string[]> {
  if (!movie.tmdb_id || USE_MOCK_SUPPORTING_DATA || !process.env.TMDB_TOKEN) {
    return movie.studio ? [movie.studio] : [];
  }
  try {
    const d = await getMovieDetails(movie.tmdb_id);
    return (d.production_companies ?? []).slice(0, 3).map((c) => c.name);
  } catch {
    return movie.studio ? [movie.studio] : [];
  }
}

function isUpcoming(movie: Movie): boolean {
  if (!movie.release_date) return false;
  return movie.release_date >= new Date().toISOString().slice(0, 10);
}

/** Same ordering as the draft pool and the homepage strip: upcoming releases by popularity. */
export async function getAnticipationRank(movie: Movie): Promise<number | null> {
  if (USE_MOCK_SUPPORTING_DATA || !isUpcoming(movie)) return null;
  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);
  const { count, error } = await supabase
    .from("movies")
    .select("id", { count: "exact", head: true })
    .gte("release_date", today)
    .or("original_language.eq.en,original_language.is.null")
    .gt("popularity", movie.popularity ?? 0);
  if (error || count === null) return null;
  return count + 1;
}

/** Wrapped in cache() so generateMetadata and the page share one lookup per request. */
export const getMovieDetail = cache(async (id: string): Promise<MovieDetail | null> => {
  const movie = await getMovieWithStats(id);
  if (!movie) return null;
  const [anticipationRank, trailerUrls, credits, studios] = await Promise.all([
    getAnticipationRank(movie),
    getTrailerUrls(movie),
    getCredits(movie.tmdb_id),
    getStudios(movie),
  ]);
  return { movie, anticipationRank, trailerUrl: trailerUrls[0] ?? null, trailerUrls, credits, studios };
});
