/**
 * A movie's soundtrack or score album, from Apple's free iTunes Search API, with a 30-second
 * preview of its first track. Looked up once per movie and cached (misses too, for 30 days).
 * SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";

export interface Soundtrack {
  preview_url: string | null;
  track_name: string | null;
  artist: string | null;
  album_name: string | null;
  album_url: string | null;
  artwork_url: string | null;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const SOUNDTRACK = /soundtrack|original score|motion picture|music from|score from|original music/i;
// movie_soundtracks isn't in the generated types yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const untyped = (c: ReturnType<typeof createAdminClient>) => c as unknown as { from: (t: string) => any };

async function lookup(title: string, year: string | null): Promise<Soundtrack | null> {
  const term = encodeURIComponent(`${title} soundtrack`);
  const res = await fetch(`https://itunes.apple.com/search?term=${term}&media=music&entity=album&limit=15&country=US`, { cache: "no-store" });
  if (!res.ok) return null;
  const albums = ((await res.json()) as { results?: Array<{ collectionId: number; collectionName: string; artistName: string; collectionViewUrl: string; artworkUrl100?: string; releaseDate?: string }> }).results ?? [];
  const t = norm(title);
  const scored = albums
    .filter((a) => norm(a.collectionName).includes(t) && SOUNDTRACK.test(a.collectionName))
    // A sequel's album ("Bad Santa 2") isn't the original's: numbers must match the title's.
    .filter((a) => {
      const extra = (norm(a.collectionName).replace(t, " ").match(/\b\d+\b/g) ?? []).filter((n) => !/^(19|20)\d\d$/.test(n));
      return extra.length === 0;
    })
    .map((a) => ({ a, s: (year && a.releaseDate?.startsWith(year) ? 2 : 0) + (/score/i.test(a.collectionName) ? 0.5 : 0) - Math.abs(norm(a.collectionName).length - t.length) / 100 }))
    .sort((x, y) => y.s - x.s);
  const album = scored[0]?.a;
  if (!album) return null;
  const tr = await fetch(`https://itunes.apple.com/lookup?id=${album.collectionId}&entity=song&limit=12&country=US`, { cache: "no-store" });
  const songs = tr.ok ? (((await tr.json()) as { results?: Array<{ wrapperType: string; trackName?: string; artistName?: string; previewUrl?: string }> }).results ?? []).filter((x) => x.wrapperType === "track" && x.previewUrl) : [];
  const song = songs[0];
  return {
    preview_url: song?.previewUrl ?? null,
    track_name: song?.trackName ?? null,
    artist: song?.artistName ?? album.artistName,
    album_name: album.collectionName,
    album_url: album.collectionViewUrl,
    artwork_url: album.artworkUrl100?.replace("100x100", "600x600") ?? null,
  };
}

/** Cached soundtrack for one movie, looking it up the first time (or after 30 days for a miss). */
export async function getSoundtrack(movieId: string): Promise<Soundtrack | null> {
  const admin = createAdminClient();
  const { data: cached } = await untyped(admin).from("movie_soundtracks").select("*").eq("movie_id", movieId).maybeSingle();
  const c = cached as (Soundtrack & { checked_at: string }) | null;
  if (c && (c.album_url || Date.now() - new Date(c.checked_at).getTime() < 30 * 86_400_000)) return c.album_url ? c : null;
  const { data: movie } = await admin.from("movies").select("title, release_date").eq("id", movieId).maybeSingle();
  if (!movie) return null;
  const found = await lookup(movie.title, movie.release_date?.slice(0, 4) ?? null).catch(() => null);
  const row = { movie_id: movieId, preview_url: null, track_name: null, artist: null, album_name: null, album_url: null, artwork_url: null, ...(found ?? {}), checked_at: new Date().toISOString() };
  await untyped(admin).from("movie_soundtracks").upsert(row, { onConflict: "movie_id" });
  return found;
}

/** Cached soundtracks for several movies (no lookups; for the feed). */
export async function cachedSoundtracks(movieIds: string[]): Promise<Map<string, Soundtrack>> {
  if (!movieIds.length) return new Map();
  const { data } = await untyped(createAdminClient()).from("movie_soundtracks").select("*").in("movie_id", movieIds);
  return new Map(((data ?? []) as unknown as Array<Soundtrack & { movie_id: string }>).filter((r) => r.album_url).map((r) => [r.movie_id, r]));
}

/** Average soundtrack rating for a movie. */
export async function soundtrackAverage(movieId: string): Promise<{ avg: number; count: number } | null> {
  const { data } = await createAdminClient().from("ratings").select("score").eq("movie_id", movieId).eq("role", "soundtrack").limit(5000);
  const xs = (data ?? []).map((r) => Number(r.score));
  return xs.length ? { avg: Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10, count: xs.length } : null;
}

/** One song from a soundtrack album, with its 30-second Apple Music preview. */
export interface SoundtrackSong {
  id: number;
  name: string;
  artist: string;
  preview: string;
  movie_id?: string;
}

export const APPLE_PREVIEW = /^https:\/\/audio-ssl\.itunes\.apple\.com\//;

/** The album's songs that have previews, in album order (the first is the "main" one). */
export async function getSoundtrackSongs(movieId: string): Promise<{ album: Soundtrack | null; songs: SoundtrackSong[] }> {
  const album = await getSoundtrack(movieId).catch(() => null);
  // Album links look like …/album/name/id123 (iTunes) or …/album/name/123?uo=4 (Apple Music).
  const id = album?.album_url?.match(/\/id(\d+)/)?.[1] ?? album?.album_url?.match(/\/(\d{5,})(?:[?#/]|$)/)?.[1] ?? album?.album_url?.match(/[?&]i?d=(\d+)/)?.[1];
  if (!album || !id) return { album, songs: [] };
  const res = await fetch(`https://itunes.apple.com/lookup?id=${id}&entity=song&limit=60&country=US`, { next: { revalidate: 86400 } }).catch(() => null);
  if (!res?.ok) return { album, songs: [] };
  const rows = ((await res.json()) as { results?: Array<{ wrapperType: string; trackId?: number; trackName?: string; artistName?: string; previewUrl?: string; trackNumber?: number; discNumber?: number }> }).results ?? [];
  const songs = rows
    .filter((r) => r.wrapperType === "track" && r.previewUrl && r.trackId && r.trackName)
    .sort((a, b) => (a.discNumber ?? 1) - (b.discNumber ?? 1) || (a.trackNumber ?? 0) - (b.trackNumber ?? 0))
    .map((r) => ({ id: r.trackId!, name: r.trackName!, artist: r.artistName ?? "", preview: r.previewUrl!, movie_id: movieId }));
  return { album, songs };
}

/** A song someone picked, checked (Apple preview only, short strings). */
export function cleanSong(v: unknown, movieId: string): SoundtrackSong | null {
  const s = v as Partial<SoundtrackSong> | null;
  if (!s || typeof s.preview !== "string" || !APPLE_PREVIEW.test(s.preview)) return null;
  return { id: Number(s.id) || 0, name: String(s.name ?? "").slice(0, 160), artist: String(s.artist ?? "").slice(0, 160), preview: s.preview.slice(0, 500), movie_id: movieId };
}
