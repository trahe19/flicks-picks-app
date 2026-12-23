/** Your watchlist, Top Four favorites, and profile privacy. SERVER-ONLY. */
import { createAdminClient } from "@/lib/supabase/admin";

export interface LibraryMovie {
  id: string;
  title: string;
  poster_url: string | null;
  release_date: string | null;
}

export async function isOnWatchlist(userId: string, movieId: string): Promise<boolean> {
  const { data } = await createAdminClient().from("watchlist").select("movie_id").eq("user_id", userId).eq("movie_id", movieId).maybeSingle();
  return !!data;
}

export async function setWatchlist(userId: string, movieId: string, on: boolean): Promise<void> {
  const admin = createAdminClient();
  if (on) {
    const { error } = await admin.from("watchlist").upsert({ user_id: userId, movie_id: movieId }, { onConflict: "user_id,movie_id", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
  } else {
    await admin.from("watchlist").delete().eq("user_id", userId).eq("movie_id", movieId);
  }
}

export async function getWatchlist(userId: string): Promise<LibraryMovie[]> {
  const { data } = await createAdminClient()
    .from("watchlist")
    .select("created_at, movies(id, title, poster_url, release_date)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(500);
  type R = { movies: LibraryMovie | null };
  return ((data ?? []) as unknown as R[]).map((r) => r.movies!).filter(Boolean);
}

export async function isWatched(userId: string, movieId: string): Promise<boolean> {
  const { data } = await createAdminClient().from("watched").select("movie_id").eq("user_id", userId).eq("movie_id", movieId).maybeSingle();
  return !!data;
}

/** Mark seen / unseen. Seeing a movie takes it off your watchlist. */
export async function setWatched(userId: string, movieId: string, on: boolean): Promise<void> {
  const admin = createAdminClient();
  if (on) {
    const { error } = await admin.from("watched").upsert({ user_id: userId, movie_id: movieId }, { onConflict: "user_id,movie_id", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
    await admin.from("watchlist").delete().eq("user_id", userId).eq("movie_id", movieId);
  } else {
    await admin.from("watched").delete().eq("user_id", userId).eq("movie_id", movieId);
  }
}

/** Everything you've seen: movies you marked watched plus movies you rated, newest first. */
export async function getWatched(userId: string): Promise<LibraryMovie[]> {
  const admin = createAdminClient();
  const [{ data: marked }, { data: rated }] = await Promise.all([
    admin.from("watched").select("created_at, movies(id, title, poster_url, release_date)").eq("user_id", userId).order("created_at", { ascending: false }).limit(1000),
    admin.from("ratings").select("created_at, movies(id, title, poster_url, release_date)").eq("user_id", userId).eq("role", "movie").order("created_at", { ascending: false }).limit(2000),
  ]);
  type R = { created_at: string; movies: LibraryMovie | null };
  const rows = [...((marked ?? []) as unknown as R[]), ...((rated ?? []) as unknown as R[])].filter((r) => r.movies);
  rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
  const seen = new Set<string>();
  return rows.filter((r) => !seen.has(r.movies!.id) && seen.add(r.movies!.id)).map((r) => r.movies!);
}

export async function getTopFour(userId: string): Promise<Array<LibraryMovie | null>> {
  const { data } = await createAdminClient().from("top_four").select("slot, movies(id, title, poster_url, release_date)").eq("user_id", userId);
  type R = { slot: number; movies: LibraryMovie | null };
  const rows = (data ?? []) as unknown as R[];
  return [1, 2, 3, 4].map((s) => rows.find((r) => r.slot === s)?.movies ?? null);
}

export async function setTopFour(userId: string, movieIds: Array<string | null>): Promise<void> {
  const admin = createAdminClient();
  await admin.from("top_four").delete().eq("user_id", userId);
  const rows = movieIds
    .slice(0, 4)
    .map((movie_id, i) => (movie_id ? { user_id: userId, slot: i + 1, movie_id } : null))
    .filter((r): r is { user_id: string; slot: number; movie_id: string } => !!r);
  if (rows.length) {
    const { error } = await admin.from("top_four").insert(rows);
    if (error) throw new Error(error.message);
  }
}

export async function setProfilePublic(userId: string, isPublic: boolean): Promise<void> {
  const { error } = await createAdminClient().from("profiles").update({ is_public: isPublic }).eq("id", userId);
  if (error) throw new Error(error.message);
}
