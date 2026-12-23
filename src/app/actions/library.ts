"use server";
import { cleanSong } from "@/services/soundtrack.service";
import { setThemeTrack } from "@/services/music.service";
import { createAdminClient } from "@/lib/supabase/admin";
import { setAutoplay, setThemeMovie } from "@/services/music.service";
import { getSoundtrack } from "@/services/soundtrack.service";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { ensureMovieFromTmdb } from "@/services/movie-import.service";
import { setWatchlist, setWatched, setTopFour, setProfilePublic } from "@/services/library.service";
import { getNotifications, markAllRead, unreadCount } from "@/services/notifications.service";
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

/** Mark a movie watched (or not). Watched movies leave your watchlist and your "For you" picks. */
export async function watchedAction(input: { movieId?: string; tmdbId?: number; on: boolean }): Promise<{ error?: string; movieId?: string }> {
  try {
    const userId = await me();
    const movieId = input.movieId ?? (input.tmdbId ? await ensureMovieFromTmdb(input.tmdbId) : null);
    if (!movieId) throw new Error("Unknown movie.");
    await setWatched(userId, movieId, input.on);
    revalidatePath(`/u/${userId}`);
    revalidatePath("/top");
    return { movieId };
  } catch (e) {
    return fail(e, "Couldn't update your watched list.");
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

/** The bell's badge count, polled while the site is open. */
export async function unreadAction(): Promise<number> {
  try {
    return await unreadCount(await me());
  } catch {
    return 0;
  }
}

export async function markReadAction(): Promise<void> {
  try {
    await markAllRead(await me());
  } catch {
    // signed out: nothing to mark
  }
}

export async function autoplayAction(on: boolean): Promise<{ error?: string }> {
  try {
    await setAutoplay(await me(), on);
    revalidatePath("/profile");
    return {};
  } catch (e) {
    return fail(e, "Couldn't change that setting.");
  }
}

/** Pick the movie whose soundtrack plays on your profile (null to clear). Looks the album up now. */
export async function themeAction(movieId: string | null): Promise<{ error?: string; found?: boolean }> {
  try {
    const userId = await me();
    // Only save a theme that can actually play.
    const found = movieId ? !!(await getSoundtrack(movieId))?.preview_url : true;
    if (!found) return { found: false };
    await setThemeMovie(userId, movieId);
    revalidatePath(`/u/${userId}`);
    revalidatePath("/profile");
    return { found };
  } catch (e) {
    return fail(e, "Couldn't set your theme.");
  }
}

/** Movies in our catalog by title, most popular first (for picking a profile theme). */
export async function searchCatalogMoviesAction(q: string): Promise<Array<{ id: string; title: string; year: string | null; poster: string | null }>> {
  const text = q.trim();
  if (text.length < 2) return [];
  const { data } = await createAdminClient()
    .from("movies")
    .select("id, title, release_date, poster_url, popularity")
    .ilike("title", `%${text.replace(/[%_]/g, "")}%`)
    .order("popularity", { ascending: false })
    .limit(8);
  return (data ?? []).map((m) => ({ id: m.id, title: m.title, year: m.release_date?.slice(0, 4) ?? null, poster: m.poster_url }));
}

/** Pick which song from your theme movie's soundtrack plays on your profile. */
export async function themeTrackAction(movieId: string, track: unknown): Promise<{ error?: string }> {
  try {
    const userId = await me();
    const song = cleanSong(track, movieId);
    await setThemeTrack(userId, song ? { name: song.name, preview: song.preview, movie_id: movieId } : null);
    revalidatePath(`/u/${userId}`);
    return {};
  } catch (e) {
    return fail(e, "Couldn't set your theme song.");
  }
}
