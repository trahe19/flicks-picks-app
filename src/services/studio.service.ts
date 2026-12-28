/**
 * Studio edits: several moments from movies' official YouTube videos played back to back (each with
 * its own speed), a royalty-free song with effects (slowed, reverb, bass…), and an optional voiceover.
 * Nothing is downloaded or re-encoded: the edit is a recipe the player follows. SERVER-ONLY.
 */
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMovieImages, searchMovies, tmdbImageUrl, tmdbPosterUrl } from "@/lib/tmdb/client";
import { TRACK_URL, trackSource } from "@/utils/music-source";
import { movieVideos, type ClipTrack, type ClipVideo } from "@/services/clip.service";
import { GIPHY_MP4 } from "@/utils/giphy";
import { FX_FILTERS, FX_MOTIONS, FX_OVERLAYS, FX_TEXT_COLORS, FX_TEXT_STYLES, FX_TRANSITIONS } from "@/utils/studio-fx";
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
  /** A look (see FX_FILTERS). */
  filter?: string;
  /** Movement over the clip (see FX_MOTIONS). */
  zoom?: string;
  /** How the clip comes in / goes out (see FX_TRANSITIONS). */
  intro?: string;
  outro?: string;
  /** Fine tuning, each −1 to 1 (blur 0 to 1). */
  bright?: number;
  contrast?: number;
  sat?: number;
  warmth?: number;
  blur?: number;
  /** Layers on top of the picture (see FX_OVERLAYS). */
  overlays?: string[];
  /** Flip left to right. */
  mirror?: boolean;
  /** White flicker all through the clip. */
  strobe?: boolean;
  /** Digital glitch jumps all through the clip. */
  glitch?: boolean;
  /** Words on screen over the clip. */
  text?: string;
  textStyle?: string;
  textPos?: "top" | "middle" | "bottom";
  textColor?: string;
}
const has = (list: readonly string[], v: unknown): v is string => typeof v === "string" && list.includes(v);
function cleanFx(v: unknown): ClipFx | undefined {
  const f = v as Partial<ClipFx> | null;
  if (!f || typeof f !== "object") return undefined;
  const out: ClipFx = {};
  const secs = (x: unknown) => (typeof x === "number" && x > 0 ? Math.min(3, Math.round(x * 10) / 10) : undefined);
  const dial = (x: unknown, lo = -1) => (typeof x === "number" && Number.isFinite(x) && x !== 0 ? Math.round(Math.min(1, Math.max(lo, x)) * 100) / 100 || undefined : undefined);
  if (secs(f.fadeIn)) out.fadeIn = secs(f.fadeIn);
  if (secs(f.fadeOut)) out.fadeOut = secs(f.fadeOut);
  if (f.flash === true) out.flash = true;
  if (has(FX_FILTERS, f.filter) && f.filter !== "none") out.filter = f.filter;
  if (has(FX_MOTIONS, f.zoom)) out.zoom = f.zoom;
  if (has(FX_TRANSITIONS, f.intro)) out.intro = f.intro;
  if (has(FX_TRANSITIONS, f.outro)) out.outro = f.outro;
  for (const k of ["bright", "contrast", "sat", "warmth"] as const) if (dial(f[k])) out[k] = dial(f[k]);
  if (dial(f.blur, 0)) out.blur = dial(f.blur, 0);
  const ov = Array.isArray(f.overlays) ? [...new Set(f.overlays.filter((x) => has(FX_OVERLAYS, x)))] : [];
  if (ov.length) out.overlays = ov;
  if (f.mirror === true) out.mirror = true;
  if (f.strobe === true) out.strobe = true;
  if (f.glitch === true) out.glitch = true;
  if (typeof f.text === "string" && f.text.trim()) {
    out.text = f.text.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 80);
    if (has(FX_TEXT_STYLES, f.textStyle) && f.textStyle !== "classic") out.textStyle = f.textStyle;
    if (f.textPos === "top" || f.textPos === "middle") out.textPos = f.textPos;
    if (has(FX_TEXT_COLORS, f.textColor) && f.textColor !== "white") out.textColor = f.textColor;
  }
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
  /** Your own uploaded clip (plays in our player, no YouTube), or a still image (an official movie still or poster, shown for end − start seconds). */
  kind?: "youtube" | "upload" | "image" | "giphy";
  /** Who a GIPHY clip comes from (shown with "Powered by GIPHY"). */
  credit?: string;
  /** Cuts made together by Auto-cut / Auto edit (so they can be removed together). Editing only. */
  group?: string;
  url?: string;
  /** Small picture of the clip (uploads). */
  thumb?: string;
  /** Length of the whole source video (Studio only, for trimming a clip after it's added). */
  dur?: number;
  /** Clip effects. */
  fx?: ClipFx;
}

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
/** TMDB image URLs a still may use. */
const STILL_URL = /^https:\/\/image\.tmdb\.org\/t\/p\/(w300|w780|w1280|original)\/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$/;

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
  /** The song's beat on the edit's clock (for effects that hit on the beat): seconds per beat and one beat's time. */
  beat?: { period: number; at: number };
  /** The whole edit made into one video file (uploaded clips only): the Lobby plays this instantly. */
  rendered?: { url: string; poster: string | null; type: string };
  /** The picture the Lobby shows for this edit (a frame you picked). */
  cover?: string;
}

/** A cover: a frame grabbed from your own clip (small JPEG), a movie still, or a YouTube frame. */
export function cleanCover(c: unknown): string | null {
  if (typeof c !== "string") return null;
  if (c.startsWith("data:image/jpeg;base64,") && c.length < 120_000) return c;
  if (STILL_URL.test(c)) return c;
  if (/^https:\/\/i\.ytimg\.com\/vi\/[A-Za-z0-9_-]{11}\/(hqdefault|mqdefault|sddefault|maxresdefault|hq1|hq2|hq3|1|2|3)\.jpg$/.test(c)) return c;
  return null;
}

/** A rendered edit must be a file in your own Studio video folder. */
function cleanRendered(r: unknown, userId: string): EditData["rendered"] | null {
  const x = r as EditData["rendered"] | null;
  const supa = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const folder = `${supa}/storage/v1/object/public/studio-video/${userId}/`;
  if (!x || !supa || typeof x.url !== "string" || !x.url.startsWith(folder) || x.url.includes("..")) return null;
  // The cover is a small JPEG kept with the post.
  const poster = typeof x.poster === "string" && x.poster.startsWith("data:image/jpeg;base64,") && x.poster.length < 90_000 ? x.poster : null;
  const type = x.type === "video/webm" ? "video/webm" : "video/mp4";
  return { url: x.url, poster, type };
}

export interface StudioMovie {
  tmdb_id: number;
  title: string;
  year: string | null;
  poster: string | null;
}

export interface StudioStill {
  /** Full-size image for the edit. */
  url: string;
  /** Small image for the picker and timeline. */
  thumb: string;
  kind: "still" | "poster";
}
/** A movie's official stills (backdrops, text-free first) and posters, for photo edits. */
export async function studioStills(tmdbId: number): Promise<StudioStill[]> {
  const { backdrops, posters } = await getMovieImages(tmdbId);
  // Clean frames (no title text) first, then the rest; best-voted first within each.
  const wide = [...backdrops].sort((a, b) => Number(!!a.iso_639_1) - Number(!!b.iso_639_1) || b.vote_average - a.vote_average).slice(0, 40);
  const tall = [...posters].filter((p) => p.iso_639_1 === "en" || !p.iso_639_1).sort((a, b) => b.vote_average - a.vote_average).slice(0, 12);
  return [
    ...wide.map((x) => ({ url: tmdbImageUrl(x.file_path, "w1280"), thumb: tmdbImageUrl(x.file_path, "w300"), kind: "still" as const })),
    ...tall.map((x) => ({ url: tmdbImageUrl(x.file_path, "w780"), thumb: tmdbImageUrl(x.file_path, "w300"), kind: "poster" as const })),
  ];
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
  const yt = segs.filter((s) => s.kind !== "upload" && s.kind !== "image" && s.kind !== "giphy");
  const hasYt = yt.length > 0;
  if (hasYt && segs.some((s) => s.kind === "image" || s.kind === "giphy")) throw new Error("Stills and GIPHY clips can't be mixed with YouTube clips. Use them with your own clips, or YouTube clips on their own.");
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
    if (s.kind === "giphy") {
      // GIPHY clips: their MP4 exactly as GIPHY returned it.
      const url = typeof s.url === "string" ? s.url : "";
      if (!GIPHY_MP4.test(url)) throw new Error("One of the GIPHY clips couldn't be found. Remove it and add it again.");
      const start = Math.max(0, Math.round(num(s.start, 0, 60, 0) * 10) / 10);
      const end = Math.max(start + 0.3, Math.round(num(s.end, 0, 60, start + 2) * 10) / 10);
      const speed = SPEEDS.includes(Number(s.speed) as (typeof SPEEDS)[number]) ? Number(s.speed) : 1;
      total += (end - start) / speed;
      const fx = cleanFx(s.fx);
      const thumb = typeof s.thumb === "string" && /^https:\/\/media[0-9]*\.giphy\.com\//.test(s.thumb) ? s.thumb : undefined;
      return { tmdb_id: 0, movie_title: clean(s.movie_title, 80) || "GIPHY clip", key: clean(s.key, 80), start, end, speed, kind: "giphy" as const, url, thumb, credit: clean(s.credit, 60) || "GIPHY", ...(fx ? { fx } : {}) };
    }
    if (s.kind === "image") {
      // Official movie stills and posters, from TMDB's image server only.
      const url = typeof s.url === "string" ? s.url : "";
      if (!STILL_URL.test(url)) throw new Error("One of the stills couldn't be found. Remove it and add it again.");
      const len = Math.round(num(Number(s.end) - Number(s.start), 0.3, 10, 2) * 10) / 10;
      total += len;
      const fx = cleanFx(s.fx);
      const thumb = typeof s.thumb === "string" && STILL_URL.test(s.thumb.replace("/w300/", "/w780/")) ? s.thumb : undefined;
      return { tmdb_id: tmdb, movie_title: clean(s.movie_title, 120), key: clean(s.key, 120), start: 0, end: len, speed: 1, kind: "image" as const, url, thumb, ...(fx ? { fx } : {}) };
    }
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
    ...(cleanRendered(input.rendered, userId) ? { rendered: cleanRendered(input.rendered, userId)! } : {}),
    ...(cleanCover(input.cover) ? { cover: cleanCover(input.cover)! } : {}),
    ...(music && input.beat && Number(input.beat.period) >= 0.2 && Number(input.beat.period) <= 3
      ? { beat: { period: Math.round(Number(input.beat.period) * 10000) / 10000, at: Math.round(num(input.beat.at, -3600, 3600, 0) * 1000) / 1000 } }
      : {}),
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
