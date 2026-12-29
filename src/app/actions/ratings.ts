"use server";

import { getSoundtrackSongs } from "@/services/soundtrack.service";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { saveRating, removeRating, setFollow, setRatingPosted } from "@/services/ratings.service";
import { ensureMovieFromTmdb } from "@/services/movie-import.service";
import type { RatingRole } from "@/types/database";
import { friendPosted } from "@/services/notifications.service";
import { after } from "next/server";

async function me(): Promise<string> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in to rate movies.");
  return user.id;
}

const fail = (e: unknown, fallback: string) => ({ error: e instanceof Error ? e.message : fallback });

export async function rateAction(input: {
  movieId: string;
  role: RatingRole;
  personId?: string | null;
  score: number;
  review?: string | null;
  watchedEarlier?: boolean;
}): Promise<{ error?: string; posted?: boolean }> {
  try {
    const userId = await me();
    const { posted } = await saveRating(userId, input);
    revalidatePath(`/movies/${input.movieId}`);
    revalidatePath(`/u/${userId}`);
    return { posted };
  } catch (e) {
    return fail(e, "Couldn't save your rating.");
  }
}

export async function removeRatingAction(movieId: string, role: RatingRole, personId?: string | null): Promise<{ error?: string }> {
  try {
    const userId = await me();
    await removeRating(userId, movieId, role, personId);
    revalidatePath(`/movies/${movieId}`);
    revalidatePath(`/u/${userId}`);
    return {};
  } catch (e) {
    return fail(e, "Couldn't remove your rating.");
  }
}

export async function followAction(userId: string, follow: boolean): Promise<{ error?: string }> {
  try {
    await setFollow(await me(), userId, follow);
    revalidatePath(`/u/${userId}`);
    revalidatePath("/lobby");
    return {};
  } catch (e) {
    return fail(e, "Couldn't update.");
  }
}

/**
 * Rate a movie we don't track yet (e.g. a classic on a /film page): adds it to the
 * catalog first, then saves the rating. Returns the new movie id so the page can
 * move to /movies/<id>.
 */
export async function rateTmdbAction(input: { tmdbId: number; score: number; review?: string | null; watchedEarlier?: boolean }): Promise<{ movieId?: string; error?: string }> {
  try {
    const userId = await me();
    if (!Number.isInteger(input.tmdbId) || input.tmdbId <= 0) throw new Error("Unknown movie.");
    const movieId = await ensureMovieFromTmdb(input.tmdbId);
    await saveRating(userId, { movieId, role: "movie", score: input.score, review: input.review, watchedEarlier: input.watchedEarlier });
    revalidatePath(`/film/${input.tmdbId}`);
    revalidatePath(`/u/${userId}`);
    return { movieId };
  } catch (e) {
    return fail(e, "Couldn't save your rating.");
  }
}

/** Stills to pick from for a rating post (the movie's, or that person in that movie). */
export async function getStillsAction(movieId: string, personId?: string | null): Promise<string[]> {
  if (!/^[0-9a-f-]{36}$/.test(movieId) || (personId && !/^[0-9a-f-]{36}$/.test(personId))) return [];
  const { getStills } = await import("@/services/stills.service");
  return getStills(movieId, personId).catch(() => []);
}

export async function postRatingAction(input: { movieId: string; role: RatingRole; personId?: string | null; posted: boolean; caption?: string | null; track?: unknown; still?: string | null }): Promise<{ error?: string }> {
  try {
    const userId = await me();
    const postedId = await setRatingPosted(userId, input);
    if (postedId) after(() => friendPosted(userId, postedId, "posted a new rating"));
    revalidatePath("/lobby");
    revalidatePath(`/u/${userId}`);
    return {};
  } catch (e) {
    return fail(e, "Couldn't post that.");
  }
}

/** A movie's soundtrack songs (for picking which one plays). */
export async function soundtrackSongsAction(movieId: string) {
  try {
    const { album, songs } = await getSoundtrackSongs(movieId);
    return { album: album ? { name: album.album_name, artwork: album.artwork_url } : null, songs };
  } catch {
    return { album: null, songs: [] };
  }
}
