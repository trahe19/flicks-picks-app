"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { ensureMovieFromTmdb } from "@/services/movie-import.service";
import { setWatchlist, setTopFour, setProfilePublic } from "@/services/library.service";
import { getNotifications, markAllRead } from "@/services/notifications.service";
import type { NotificationRow } from "@/types/database";

async function me(): Promise<string> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in first.");
  return user.id;
}
const fail = (e: unknown, fallback: string) => ({ error: e instanceof Error ? e.message : fallback });

/** Add/remove a movie on your watchlist (a TMDB movie we don't track yet is added to the catalog first). */
export async function watchlistAction(input: { movieId?: string; tmdbId?: number; on: boolean }): Promise<{ error?: string; movieId?: string }> {
  try {
    const userId = await me();
    const movieId = input.movieId ?? (input.tmdbId ? await ensureMovieFromTmdb(input.tmdbId) : null);
    if (!movieId) throw new Error("Unknown movie.");
    await setWatchlist(userId, movieId, input.on);
    revalidatePath(`/u/${userId}`);
    return { movieId };
  } catch (e) {
    return fail(e, "Couldn't update your watchlist.");
  }
}

export async function topFourAction(movieIds: Array<string | null>): Promise<{ error?: string }> {
  try {
    const userId = await me();
    await setTopFour(userId, movieIds);
    revalidatePath(`/u/${userId}`);
    revalidatePath("/profile");
    return {};
  } catch (e) {
    return fail(e, "Couldn't save your Top Four.");
  }
}

export async function privacyAction(isPublic: boolean): Promise<{ error?: string }> {
  try {
    const userId = await me();
    await setProfilePublic(userId, isPublic);
    revalidatePath(`/u/${userId}`);
    revalidatePath("/profile");
    return {};
  } catch (e) {
    return fail(e, "Couldn't change your profile setting.");
  }
}

export async function notificationsAction(): Promise<{ items: NotificationRow[]; unread: number }> {
  try {
    return await getNotifications(await me());
  } catch {
    return { items: [], unread: 0 };
  }
}

export async function markReadAction(): Promise<void> {
  try {
    await markAllRead(await me());
  } catch {
    // signed out: nothing to mark
  }
}
