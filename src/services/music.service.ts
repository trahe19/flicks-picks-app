/**
 * Music settings: whether soundtracks play by themselves (movie pages, profile themes), and your
 * profile soundtrack: a playlist of songs from any movies (or, with none picked, your No. 1's main
 * song). SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanSong } from "@/services/soundtrack.service";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => createAdminClient() as unknown as { from: (t: string) => any };

import { MAX_THEME_SONGS, type ThemeSong } from "@/utils/theme-songs";
export { MAX_THEME_SONGS, type ThemeSong };

export interface MusicPrefs {
  autoplay: boolean;
  /** Older single-movie theme (used only when no songs are picked). */
  themeMovieId: string | null;
  /** Your profile soundtrack, in play order. */
  themeSongs: ThemeSong[];
}

/** theme_track used to hold one song; now it holds the playlist. Read either. */
function readSongs(v: unknown): ThemeSong[] {
  const list = Array.isArray(v) ? v : v && typeof v === "object" ? [v] : [];
  return list
    .map((x) => x as Partial<ThemeSong>)
    .filter((x) => typeof x.preview === "string" && typeof x.movie_id === "string")
    .map((x) => ({ name: String(x.name ?? "Song"), artist: String(x.artist ?? ""), preview: x.preview!, movie_id: x.movie_id!, movie_title: String(x.movie_title ?? ""), artwork: x.artwork ?? null }));
}

/** Signed-out visitors get the default (on). */
export async function getMusicPrefs(userId: string | null): Promise<MusicPrefs> {
  if (!userId) return { autoplay: true, themeMovieId: null, themeSongs: [] };
  const { data } = await db().from("profiles").select("autoplay_music, theme_movie_id, theme_track").eq("id", userId).maybeSingle();
  return { autoplay: data?.autoplay_music !== false, themeMovieId: data?.theme_movie_id ?? null, themeSongs: readSongs(data?.theme_track) };
}

export async function setAutoplay(userId: string, on: boolean): Promise<void> {
  const { error } = await db().from("profiles").update({ autoplay_music: on }).eq("id", userId);
  if (error) throw new Error(error.message);
}

/**
 * Save your profile soundtrack. Each song is checked (Apple previews only) and labeled with its
 * movie's title and album art from our records, so nothing typed in by hand shows up.
 */
export async function setThemeSongs(userId: string, input: unknown[]): Promise<ThemeSong[]> {
  const admin = createAdminClient();
  const raw = (Array.isArray(input) ? input : []).slice(0, MAX_THEME_SONGS) as Array<{ movie_id?: unknown }>;
  const ids = [...new Set(raw.map((x) => (typeof x?.movie_id === "string" ? x.movie_id : "")).filter(Boolean))];
  const [{ data: movies }, { data: albums }] = await Promise.all([
    ids.length ? admin.from("movies").select("id, title").in("id", ids) : Promise.resolve({ data: [] as Array<{ id: string; title: string }> }),
    ids.length ? db().from("movie_soundtracks").select("movie_id, artwork_url").in("movie_id", ids) : Promise.resolve({ data: [] }),
  ]);
  const title = new Map((movies ?? []).map((m) => [m.id, m.title]));
  const art = new Map(((albums ?? []) as Array<{ movie_id: string; artwork_url: string | null }>).map((a) => [a.movie_id, a.artwork_url]));
  const seen = new Set<string>();
  const songs: ThemeSong[] = [];
  for (const x of raw) {
    const mid = typeof x?.movie_id === "string" ? x.movie_id : "";
    if (!title.has(mid)) continue;
    const s = cleanSong(x, mid);
    if (!s || seen.has(s.preview)) continue;
    seen.add(s.preview);
    songs.push({ name: s.name || "Song", artist: s.artist, preview: s.preview, movie_id: mid, movie_title: title.get(mid)!, artwork: art.get(mid) ?? null });
  }
  const { error } = await db().from("profiles").update({ theme_track: songs }).eq("id", userId);
  if (error) throw new Error(error.message);
  return songs;
}
