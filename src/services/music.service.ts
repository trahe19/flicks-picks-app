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
  /** The song you picked from that soundtrack (null = its main song). */
  themeTrack: { name: string; preview: string; movie_id?: string } | null;
}

/** Signed-out visitors get the default (on). */
export async function getMusicPrefs(userId: string | null): Promise<MusicPrefs> {
  if (!userId) return { autoplay: true, themeMovieId: null, themeTrack: null };
  const { data } = await db().from("profiles").select("autoplay_music, theme_movie_id").eq("id", userId).maybeSingle();
  const { data: t } = await db().from("profiles").select("theme_track").eq("id", userId).maybeSingle().then((r: unknown) => r, () => ({ data: null }));
  return { autoplay: data?.autoplay_music !== false, themeMovieId: data?.theme_movie_id ?? null, themeTrack: (t as { theme_track?: MusicPrefs["themeTrack"] } | null)?.theme_track ?? null };
}

export async function setAutoplay(userId: string, on: boolean): Promise<void> {
  const { error } = await db().from("profiles").update({ autoplay_music: on }).eq("id", userId);
  if (error) throw new Error(error.message);
}

export async function setThemeMovie(userId: string, movieId: string | null): Promise<void> {
  const { error } = await db().from("profiles").update({ theme_movie_id: movieId }).eq("id", userId);
  if (error) throw new Error(error.message);
  await db().from("profiles").update({ theme_track: null }).eq("id", userId);
}

/** Pick which song from your theme movie's soundtrack plays on your profile. */
export async function setThemeTrack(userId: string, track: MusicPrefs["themeTrack"]): Promise<void> {
  const { error } = await db().from("profiles").update({ theme_track: track }).eq("id", userId);
  if (error) throw new Error(error.message);
}
