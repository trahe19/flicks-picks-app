/**
 * Clips: pick a moment (up to 15 seconds) from one of a movie's official YouTube videos, set a
 * royalty-free song from Jamendo over it, and share it to the Lobby. Nothing is downloaded or
 * edited: the feed plays YouTube's own player (muted, start/end) with the song alongside.
 * SERVER-ONLY.
 */
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMovieVideos } from "@/lib/tmdb/client";

export interface ClipVideo {
  key: string; // YouTube id
  name: string;
  type: string; // Trailer, Clip, Teaser, Featurette…
}

export interface ClipTrack {
  id: string;
  name: string;
  artist: string;
  audio: string;
  image: string | null;
  share_url: string;
  license_url: string | null;
}

export interface ClipData {
  movie_id: string;
  movie_title: string;
  video: { key: string; name: string };
  start: number;
  end: number;
  track: ClipTrack | null;
}

export const MAX_CLIP_SECONDS = 15;

/** The movie's official YouTube videos, trailers first, then clips and teasers. */
export async function movieVideos(tmdbId: number | null): Promise<ClipVideo[]> {
  if (!tmdbId) return [];
  const order = ["Trailer", "Clip", "Teaser", "Featurette", "Behind the Scenes"];
  const vids = await getMovieVideos(tmdbId).catch(() => []);
  return vids
    .filter((v) => v.site === "YouTube" && /^[\w-]{11}$/.test(v.key))
    .sort((a, b) => (order.indexOf(a.type) + 10 * Number(!a.official)) - (order.indexOf(b.type) + 10 * Number(!b.official)))
    .slice(0, 12)
    .map((v) => ({ key: v.key, name: v.name, type: v.type }));
}

/** Royalty-free songs from Jamendo (Creative Commons; "no derivatives" tracks left out). */
type JamendoTrack = { id: string; name: string; artist_name: string; audio: string; image?: string; shareurl: string; license_ccurl?: string };

const unescapeHtml = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

async function jamendo(id: string, extra: Record<string, string>): Promise<JamendoTrack[]> {
  const url = new URL("https://api.jamendo.com/v3.0/tracks/");
  url.searchParams.set("client_id", id);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "20");
  url.searchParams.set("audioformat", "mp32");
  url.searchParams.set("ccnd", "false");
  url.searchParams.set("include", "licenses");
  for (const [k, v] of Object.entries(extra)) url.searchParams.set(k, v);
  const res = await fetch(url.toString(), { next: { revalidate: 3600 } }).catch(() => null);
  if (!res?.ok) return [];
  return ((await res.json()) as { results?: JamendoTrack[] }).results ?? [];
}

/**
 * Royalty-free songs from Jamendo. A vibe (phonk, lo-fi…) searches titles and descriptions first,
 * where producers actually write "phonk" or "slowed", then fills in from Jamendo's own tags.
 */
export async function searchTracks(q: string, vibe?: string): Promise<{ tracks: ClipTrack[]; configured: boolean }> {
  const id = process.env.JAMENDO_CLIENT_ID;
  if (!id) return { tracks: [], configured: false };
  const text = q.trim().slice(0, 80);
  const v = vibe && /^[a-z0-9+ -]{2,40}$/i.test(vibe) ? vibe : null;
  const lists = text
    ? [await jamendo(id, { search: text })]
    : v
      ? await Promise.all([jamendo(id, { search: v, order: "relevance" }), jamendo(id, { fuzzytags: v.replace(/[ -]/g, ""), order: "popularity_total" })])
      : [await jamendo(id, { order: "popularity_week" })];
  const seen = new Set<string>();
  const tracks: ClipTrack[] = [];
  for (const t of lists.flat()) {
    if (!t.audio?.startsWith("https://") || seen.has(t.id)) continue;
    seen.add(t.id);
    tracks.push({ id: t.id, name: unescapeHtml(t.name), artist: unescapeHtml(t.artist_name), audio: t.audio, image: t.image || null, share_url: t.shareurl, license_url: t.license_ccurl ?? null });
  }
  return { configured: true, tracks: tracks.slice(0, 30) };
}

const clean = (s: unknown, n: number) => (typeof s === "string" ? s.trim().slice(0, n) : "");

export async function createClip(
  userId: string,
  input: { movieId: string; videoKey: string; start: number; end: number; track: ClipTrack | null; caption: string | null }
): Promise<string> {
  const admin = createAdminClient();
  const { data: movie } = await admin.from("movies").select("id, title, tmdb_id").eq("id", input.movieId).maybeSingle();
  if (!movie) throw new Error("Movie not found.");
  const video = (await movieVideos(movie.tmdb_id ?? null)).find((v) => v.key === input.videoKey);
  if (!video) throw new Error("Pick one of this movie's videos.");
  const start = Math.max(0, Math.floor(Number(input.start) || 0));
  const end = Math.min(start + MAX_CLIP_SECONDS, Math.max(start + 2, Math.floor(Number(input.end) || 0)));
  const t = input.track;
  const track: ClipTrack | null =
    t && typeof t.audio === "string" && /^https:\/\/[\w.-]*jamendo\.com\//.test(t.audio)
      ? { id: clean(t.id, 20), name: clean(t.name, 120), artist: clean(t.artist, 120), audio: t.audio, image: typeof t.image === "string" && t.image.startsWith("https://") ? t.image : null, share_url: clean(t.share_url, 300), license_url: t.license_url ? clean(t.license_url, 300) : null }
      : null;
  const data: ClipData = { movie_id: movie.id, movie_title: movie.title, video: { key: video.key, name: video.name }, start, end, track };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = admin as unknown as { from: (t: string) => any };
  const { data: row, error } = await db
    .from("lobby_posts")
    .insert({
      user_id: userId,
      game: "clip",
      round_key: `${movie.id}:${randomUUID().slice(0, 8)}`,
      headline: `A clip from ${movie.title}`.slice(0, 200),
      caption: clean(input.caption, 500) || null,
      data,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return row.id as string;
}
