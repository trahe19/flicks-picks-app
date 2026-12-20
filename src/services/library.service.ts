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
