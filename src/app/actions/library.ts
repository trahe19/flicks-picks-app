"use server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMusicPrefs, setAutoplay, setThemeSongs, MAX_THEME_SONGS, type ThemeSong } from "@/services/music.service";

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

/** Your profile soundtrack (for the settings and the movie-page "add" buttons). */
export async function myThemeSongsAction(): Promise<{ signedIn: boolean; songs: ThemeSong[] }> {
  try {
    return { signedIn: true, songs: (await getMusicPrefs(await me())).themeSongs };
  } catch {
    return { signedIn: false, songs: [] };
  }
}

/** Replace your profile soundtrack (adding, removing or reordering songs). */
export async function themeSongsAction(songs: unknown[]): Promise<{ error?: string; songs?: ThemeSong[] }> {
  try {
    const userId = await me();
    const saved = await setThemeSongs(userId, songs);
    revalidatePath(`/u/${userId}`);
    return { songs: saved };
  } catch (e) {
    return fail(e, "Couldn't save your profile soundtrack.");
  }
}

/** Add or remove one song from your profile soundtrack (from a movie page). */
export async function toggleThemeSongAction(movieId: string, song: unknown, on: boolean): Promise<{ error?: string; songs?: ThemeSong[] }> {
  try {
    const userId = await me();
    const current = (await getMusicPrefs(userId)).themeSongs;
    const preview = (song as { preview?: string } | null)?.preview;
    let next: unknown[] = current.filter((x) => x.preview !== preview);
    if (on) {
      if (current.length >= MAX_THEME_SONGS && next.length === current.length) throw new Error(`Your profile soundtrack holds ${MAX_THEME_SONGS} songs. Remove one first.`);
      next = [...next, { ...(song as object), movie_id: movieId }];
    }
    const saved = await setThemeSongs(userId, next);
    revalidatePath(`/u/${userId}`);
    return { songs: saved };
  } catch (e) {
    return fail(e, "Couldn't update your profile soundtrack.");
  }
}

/** Welcome step: save the four favorites picked from search (ours or any TMDB movie). */
export async function welcomeTopFourAction(picks: Array<{ movieId?: string; tmdbId?: number }>): Promise<{ error?: string }> {
  try {
    const userId = await me();
    const ids: Array<string | null> = [];
    for (const p of picks.slice(0, 4)) {
      if (p.movieId && /^[0-9a-f-]{36}$/.test(p.movieId)) ids.push(p.movieId);
      else if (typeof p.tmdbId === "number" && Number.isInteger(p.tmdbId) && p.tmdbId > 0) ids.push(await ensureMovieFromTmdb(p.tmdbId));
    }
    while (ids.length < 4) ids.push(null);
    await setTopFour(userId, ids);
    revalidatePath(`/u/${userId}`);
    return {};
  } catch (e) {
    return fail(e, "Couldn't save your favorites.");
  }
}
