/**
 * Studio edits: several moments from movies' official YouTube videos played back to back (each with
 * its own speed), a royalty-free song with effects (slowed, reverb, bass…), and an optional voiceover.
 * Nothing is downloaded or re-encoded: the edit is a recipe the player follows. SERVER-ONLY.
 */
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { searchMovies, tmdbPosterUrl } from "@/lib/tmdb/client";
import { TRACK_URL, trackSource } from "@/utils/music-source";
import { movieVideos, type ClipTrack, type ClipVideo } from "@/services/clip.service";
import { SceneSearchError, embeddableIds, searchScenes } from "@/lib/youtube/client";

export const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2] as const;
export const MAX_EDIT_SECONDS = 180;

/** CapCut-style clip effects. */
export interface ClipFx {
  /** Seconds to fade in from black / out to black. */
  fadeIn?: number;
  fadeOut?: number;
  /** A quick white flash as the clip starts. */
  flash?: boolean;
  /** A look: bw, vintage, vivid, dramatic, cool, warm, dream. */
  filter?: string;
  /** Slow push in or pull out over the clip. */
  zoom?: "in" | "out";
  /** Words on screen over the clip. */
  text?: string;
}
const FILTER_NAMES = ["none", "bw", "vintage", "vivid", "dramatic", "cool", "warm", "dream"];
function cleanFx(v: unknown): ClipFx | undefined {
  const f = v as Partial<ClipFx> | null;
  if (!f || typeof f !== "object") return undefined;
  const out: ClipFx = {};
  const secs = (x: unknown) => (typeof x === "number" && x > 0 ? Math.min(3, Math.round(x * 10) / 10) : undefined);
  if (secs(f.fadeIn)) out.fadeIn = secs(f.fadeIn);
  if (secs(f.fadeOut)) out.fadeOut = secs(f.fadeOut);
  if (f.flash === true) out.flash = true;
  if (typeof f.filter === "string" && FILTER_NAMES.includes(f.filter) && f.filter !== "none") out.filter = f.filter;
  if (f.zoom === "in" || f.zoom === "out") out.zoom = f.zoom;
  if (typeof f.text === "string" && f.text.trim()) out.text = f.text.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 80);
  return Object.keys(out).length ? out : undefined;
}

export interface EditSegment {
  tmdb_id: number;
  movie_title: string;
  /** YouTube video id, or "upload:<id>" for your own clip. */
  key: string;
  start: number;
  end: number;
  speed: number;
  /** Your own uploaded clip (plays in our player, no YouTube). */
  kind?: "youtube" | "upload";
  url?: string;
  /** Small picture of the clip (uploads). */
  thumb?: string;
  /** Length of the whole source video (Studio only, for trimming a clip after it's added). */
  dur?: number;
  /** Clip effects. */
  fx?: ClipFx;
}

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export interface EditMusic {
  track: ClipTrack;
  /** Playback speed of the song (0.7 = slowed, 1.25 = sped up). Pitch moves with it. */
  rate: number;
  /** 0–1. */
  reverb: number;
  /** Low-end boost in dB, 0–12. */
  bass: number;
  /** 0–1. */
  volume: number;
  /** Where in the song the edit's music starts (seconds). */
  start?: number;
}

/** An extra sound on top of the edit (a second song, a sound effect), placed on the timeline. */
export interface EditLayer {
  track: ClipTrack;
  /** When it starts in the edit (seconds). */
  at: number;
  /** Where in the song it starts (seconds). */
  start: number;
  /** How long it plays (seconds). */
  length: number;
  /** 0–1. */
  volume: number;
}
export const MAX_LAYERS = 4;

export interface EditData {
  title: string;
  segments: EditSegment[];
  music: EditMusic | null;
  /** Extra sounds layered on top. */
  layers?: EditLayer[];
  voice: { url: string; volume: number } | null;
  /** Volume of the movie clips themselves, 0–1. */
  clipVolume: number;
}

export interface StudioMovie {
  tmdb_id: number;
  title: string;
  year: string | null;
  poster: string | null;
}

export async function searchStudioMovies(q: string): Promise<StudioMovie[]> {
  if (q.trim().length < 2) return [];
  const hits = (await searchMovies(q.trim())) as Array<Awaited<ReturnType<typeof searchMovies>>[number] & { original_language?: string; popularity?: number }>;
  return hits
    .filter((m) => m.original_language === "en" || !m.original_language)
    .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
    .slice(0, 8)
    .map((m) => ({ tmdb_id: m.id, title: m.title, year: m.release_date?.slice(0, 4) ?? null, poster: m.poster_path ? tmdbPosterUrl(m.poster_path, "w185") : null }));
}

const num = (v: unknown, lo: number, hi: number, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const clean = (s: unknown, n: number) => (typeof s === "string" ? s.trim().slice(0, n) : "");

/**
 * Scenes from a movie on YouTube ("final scene", "opening", a famous line). Embeddable videos only,
 * official channels first. `configured: false` when there's no YouTube API key.
 */
export async function searchMovieScenes(
  title: string,
  year: string | null,
  q: string,
): Promise<{ configured: boolean; scenes: ClipVideo[]; problem?: "quota" | "key" | "other" }> {
  const text = q.trim().slice(0, 80);
  if (!text) return { configured: true, scenes: [] };
  const query = `${title}${year ? ` ${year}` : ""} ${text}${/scene|clip|ending|opening/i.test(text) ? "" : " scene"}`;
  try {
    let hits = await searchScenes(query);
    if (hits === null) return { configured: false, scenes: [] };
    // Nothing for the exact wording: try the movie on its own (clips, scenes, featurettes).
    if (!hits.length) hits = (await searchScenes(`${title}${year ? ` ${year}` : ""} movie clip`)) ?? [];
    return { configured: true, scenes: hits.slice(0, 12).map((h) => ({ key: h.key, name: h.title, type: h.channel })) };
  } catch (e) {
    console.error("scene search", e);
    return { configured: true, scenes: [], problem: e instanceof SceneSearchError ? e.kind : "other" };
  }
}

/** Check an edit against real data (videos belong to their movies, length cap) and post it. */
export async function createEdit(userId: string, input: EditData, caption: string | null): Promise<string> {
  const segs = (input.segments ?? []).slice(0, 20);
  if (!segs.length) throw new Error("Add at least one clip.");
  const uploadPrefix = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/studio-video/${userId}/`;
  const yt = segs.filter((s) => s.kind !== "upload");
  const byMovie = new Map<number, Set<string>>();
  for (const id of new Set(yt.map((s) => Number(s.tmdb_id)))) {
    byMovie.set(id, new Set((await movieVideos(id)).map((v) => v.key)));
  }
  // Clips found with scene search aren't in the movie's official list: check YouTube says they're
  // public and allowed to play embedded.
  const searched = yt.filter((s) => !byMovie.get(Number(s.tmdb_id))?.has(s.key)).map((s) => s.key);
  const okSearched = searched.length ? await embeddableIds(searched) : new Set<string>();
  let total = 0;
  const segments: EditSegment[] = segs.map((s) => {
    const tmdb = Number(s.tmdb_id) || 0;
    const upload = s.kind === "upload";
    if (upload) {
      // Your own clips must be files you uploaded to the Studio.
      if (typeof s.url !== "string" || !s.url.startsWith(uploadPrefix) || s.url.includes("..")) throw new Error("One of your uploaded clips couldn't be found. Upload it again.");
    } else if (!byMovie.get(tmdb)?.has(s.key) && !okSearched.has(s.key)) throw new Error("One of the clips can't be played here anymore. Remove it and try another.");
    const start = Math.max(0, Math.round(num(s.start, 0, 36000, 0) * 10) / 10);
    const end = Math.max(start + 0.5, Math.round(num(s.end, 0, 36000, start + 3) * 10) / 10);
    const speed = SPEEDS.includes(Number(s.speed) as (typeof SPEEDS)[number]) ? Number(s.speed) : 1;
    total += (end - start) / speed;
    const thumb = typeof s.thumb === "string" && s.thumb.startsWith("data:image/jpeg;base64,") && s.thumb.length < 60_000 ? s.thumb : undefined;
    const fx = cleanFx(s.fx);
    return upload
      ? { tmdb_id: tmdb, movie_title: clean(s.movie_title, 120) || "My clip", key: clean(s.key, 60), start, end, speed, kind: "upload" as const, url: s.url, thumb, ...(fx ? { fx } : {}) }
      : { tmdb_id: tmdb, movie_title: clean(s.movie_title, 120), key: s.key, start, end, speed, ...(fx ? { fx } : {}) };
  });
  if (total > MAX_EDIT_SECONDS + 0.5) throw new Error(`Edits can be up to ${MAX_EDIT_SECONDS} seconds.`);

  const cleanTrack = (t: ClipTrack): ClipTrack => ({
    id: clean(t.id, 20),
    name: clean(t.name, 120),
    artist: clean(t.artist, 120),
    audio: t.audio,
    image: typeof t.image === "string" && t.image.startsWith("https://") ? t.image : null,
    share_url: clean(t.share_url, 300),
    license_url: t.license_url ? clean(t.license_url, 300) : null,
    source: trackSource(t),
  });
  const m = input.music;
  const music: EditMusic | null =
    m?.track && typeof m.track.audio === "string" && TRACK_URL.test(m.track.audio)
      ? {
          track: cleanTrack(m.track),
          rate: num(m.rate, 0.5, 1.5, 1),
          reverb: num(m.reverb, 0, 1, 0),
          bass: num(m.bass, 0, 12, 0),
          volume: num(m.volume, 0, 1, 0.8),
          start: num(m.start, 0, 3600, 0),
        }
      : null;
  const supa = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const v = input.voice;
  const voice =
    v && typeof v.url === "string" && supa && v.url.startsWith(`${supa}/storage/v1/object/public/studio-audio/${userId}/`)
      ? { url: v.url, volume: num(v.volume, 0, 1, 1) }
      : null;

  const layers: EditLayer[] = (Array.isArray(input.layers) ? input.layers : [])
    .filter((l) => l?.track && typeof l.track.audio === "string" && TRACK_URL.test(l.track.audio))
    .slice(0, MAX_LAYERS)
    .map((l) => ({ track: cleanTrack(l.track), at: num(l.at, 0, MAX_EDIT_SECONDS, 0), start: num(l.start, 0, 3600, 0), length: num(l.length, 0.5, MAX_EDIT_SECONDS, 5), volume: num(l.volume, 0, 1, 0.8) }));

  const data: EditData = {
    title: clean(input.title, 80) || `Edit: ${segments[0].movie_title}`,
    segments,
    music,
    ...(layers.length ? { layers } : {}),
    voice,
    clipVolume: num(input.clipVolume, 0, 1, music || voice ? 0 : 1),
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = createAdminClient() as unknown as { from: (t: string) => any };
  const { data: row, error } = await db
    .from("lobby_posts")
    .insert({ user_id: userId, game: "edit", round_key: `edit:${randomUUID().slice(0, 12)}`, headline: data.title, caption: clean(caption, 500) || null, data })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return row.id as string;
}
