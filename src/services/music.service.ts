/**
 * Music settings: whether soundtracks play by themselves (movie pages, profile themes), and the
 * movie whose soundtrack plays on your profile. SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => createAdminClient() as unknown as { from: (t: string) => any };

export interface MusicPrefs {
  autoplay: boolean;
  themeMovieId: string | null;
}

/** Signed-out visitors get the default (on). */
export async function getMusicPrefs(userId: string | null): Promise<MusicPrefs> {
  if (!userId) return { autoplay: true, themeMovieId: null };
  const { data } = await db().from("profiles").select("autoplay_music, theme_movie_id").eq("id", userId).maybeSingle();
  return { autoplay: data?.autoplay_music !== false, themeMovieId: data?.theme_movie_id ?? null };
}

export async function setAutoplay(userId: string, on: boolean): Promise<void> {
  const { error } = await db().from("profiles").update({ autoplay_music: on }).eq("id", userId);
  if (error) throw new Error(error.message);
}

export async function setThemeMovie(userId: string, movieId: string | null): Promise<void> {
  const { error } = await db().from("profiles").update({ theme_movie_id: movieId }).eq("id", userId);
  if (error) throw new Error(error.message);
}
