/**
 * Frame by Frame: the stills for a movie, hardest first. TMDB stills only, cached for a day.
 * SERVER-ONLY.
 */
import { unstable_cache } from "next/cache";
import { getMovieImages, tmdbImageUrl, type TmdbImage } from "@/lib/tmdb/client";
import { getAllTimeLookup } from "@/services/all-time.service";
import { FRAMES_TRIES } from "@/utils/daily-games";

async function buildStills(movieId: string, known: number | null): Promise<string[]> {
  const tmdbId = known ?? (await getAllTimeLookup())[movieId]?.tmdbId;
  if (!tmdbId) return [];
  const { backdrops } = await getMovieImages(tmdbId).catch(() => ({ backdrops: [] as TmdbImage[] }));
  // Textless stills (no title lettering to give it away), least-known first: the most famous
  // frame comes last, as the final clue.
  const clean = backdrops.filter((b) => b.iso_639_1 === null && b.width >= b.height);
  const pool = (clean.length >= FRAMES_TRIES ? clean : backdrops.filter((b) => b.width >= b.height)).sort((a, b) => a.vote_average - b.vote_average);
  if (!pool.length) return [];
  // Spread the picks across the list (not the six most obscure), ending on the best-known one.
  const picks: TmdbImage[] = [];
  for (let i = 0; i < FRAMES_TRIES; i++) picks.push(pool[Math.round((i * (pool.length - 1)) / Math.max(1, FRAMES_TRIES - 1))]);
  return [...new Set(picks.map((p) => tmdbImageUrl(p.file_path, "w780")))];
}

export const getFramesStills = (movieId: string, tmdbId: number | null = null) =>
  unstable_cache(() => buildStills(movieId, tmdbId), ["frames-stills-v1", movieId], { revalidate: 86400 })();
