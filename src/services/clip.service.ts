/**
 * Clips: pick a moment (up to 15 seconds) from one of a movie's official YouTube videos, set a
 * royalty-free song (Audius or Jamendo) over it, and share it to the Lobby. Nothing is downloaded or
 * edited: the feed plays YouTube's own player (muted, start/end) with the song alongside.
 * SERVER-ONLY.
 */
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMovieVideos } from "@/lib/tmdb/client";
import { TRACK_URL, trackSource } from "@/utils/music-source";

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
  /** Where the song streams from (credited on posts). Older posts have none: Jamendo. */
  source?: "audius" | "jamendo";
}

export { TRACK_URL, trackSource, sourceLabel } from "@/utils/music-source";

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

// ── Audius: an open catalog full of phonk, slowed + reverb, funk and edit audios. Apps may stream
// it under the Open Music License (credit the artist, link the track, name the license). ─────────
const OML = "https://openaudiofoundation.org/open-music-license.pdf";
type AudiusTrack = {
  id: string;
  title: string;
  user?: { name?: string; handle?: string };
  artwork?: Record<string, string> | null;
  permalink?: string;
  duration?: number;
  play_count?: number;
  is_streamable?: boolean;
  is_unlisted?: boolean;
  stream_conditions?: unknown;
  genre?: string;
};
/** Not music, or not something to put on a public feed. */
const NOT_MUSIC_GENRES = /^(podcasts?|spoken word|audiobooks?|comedy|kids)$/i;
const BAD_TITLE = /\b(moan\w*|nsfw|porn\w*|sex\w*|orgasm\w*|asmr|erotic\w*|nude\w*|onlyfans|fart\w*|sound ?effects?|sfx|white noise|ringtone|test upload|untitled)\b/i;
/** What a vibe chip searches for on Audius. */
const AUDIUS_VIBE: Record<string, string[]> = {
  phonk: ["phonk", "drift phonk"],
  lofi: ["lofi"],
  trap: ["trap beat"],
  synthwave: ["synthwave"],
  epic: ["epic cinematic"],
  sad: ["sad slowed"],
  chill: ["chill"],
  drill: ["drill"],
  dark: ["dark phonk"],
  "hip hop": ["hip hop beat"],
  slowed: ["slowed reverb", "slowed"],
  funk: ["brazilian funk", "funk phonk"],
  "sped up": ["sped up"],
  "jersey club": ["jersey club"],
  edit: ["edit audio", "sigma edit"],
  romance: ["love song"],
  hype: ["hype"],
  emotional: ["emotional"],
  cinematic: ["cinematic"],
  happy: ["feel good"],
  "r&b": ["rnb"],
};

async function audius(path: string, params: Record<string, string>): Promise<AudiusTrack[]> {
  const url = new URL(`https://api.audius.co/v1${path}`);
  url.searchParams.set("app_name", "FlicksPicks");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url.toString(), { next: { revalidate: 1800 } }).catch(() => null);
  if (!res?.ok) return [];
  return ((await res.json().catch(() => ({}))) as { data?: AudiusTrack[] }).data ?? [];
}

function fromAudius(t: AudiusTrack): ClipTrack | null {
  if (t.is_streamable === false || t.is_unlisted || t.stream_conditions || !/^[A-Za-z0-9]{1,20}$/.test(t.id)) return null;
  if (!t.duration || t.duration < 40 || t.duration > 600) return null;
  if ((t.genre && NOT_MUSIC_GENRES.test(t.genre)) || BAD_TITLE.test(t.title)) return null;
  const art = t.artwork?.["480x480"] ?? t.artwork?.["150x150"] ?? null;
  return {
    id: t.id,
    name: unescapeHtml(t.title),
    artist: t.user?.name || t.user?.handle || "Unknown artist",
    audio: `https://api.audius.co/v1/tracks/${t.id}/stream?app_name=FlicksPicks`,
    image: art && art.startsWith("https://") ? art : null,
    share_url: t.permalink ? `https://audius.co${t.permalink}` : "https://audius.co",
    license_url: OML,
    source: "audius",
  };
}

/** Feelings and genres people search for, mapped to Audius's own mood and genre tags. */
const MOOD_WORDS: Array<[RegExp, string[]]> = [
  [/\b(romanc\w*|romantic|love|lovers?|date|crush|wedding|kiss)\b/i, ["Romantic", "Sensual", "Tender"]],
  [/\b(sad|emotional|heartbreak\w*|cry\w*|tears?|lonely|grief|nostalgi\w*)\b/i, ["Melancholy", "Yearning", "Sentimental"]],
  [/\b(hype|energy|energetic|workout|gym|intense|pump\w*|fight)\b/i, ["Energizing", "Aggressive", "Excited"]],
  [/\b(chill|calm|relax\w*|peaceful|soft|sleepy)\b/i, ["Easygoing", "Peaceful", "Cool"]],
  [/\b(epic|cinematic|trailer|heroic|inspir\w*|triumph\w*|victory)\b/i, ["Stirring", "Empowering"]],
  [/\b(dark|creepy|horror|scary|villain|menac\w*|eerie)\b/i, ["Brooding", "Gritty", "Serious"]],
  [/\b(happy|upbeat|fun|funny|party|summer|feel ?good)\b/i, ["Upbeat", "Excited", "Easygoing"]],
  [/\b(angry|rage|mad|aggressive)\b/i, ["Aggressive", "Defiant", "Fiery"]],
  [/\b(sexy|sensual|smooth)\b/i, ["Sensual", "Cool"]],
];
const GENRE_WORDS: Array<[RegExp, string]> = [
  [/\b(r&b|rnb|soul)\b/i, "R&B/Soul"],
  [/\b(hip ?hop|rap)\b/i, "Hip-Hop/Rap"],
  [/\btrap\b/i, "Trap"],
  [/\blo-?fi\b/i, "Lo-Fi"],
  [/\bpop\b/i, "Pop"],
  [/\brock\b/i, "Rock"],
  [/\bcountry\b/i, "Country"],
  [/\bjazz\b/i, "Jazz"],
  [/\bclassical|orchestra\w*|piano\b/i, "Classical"],
  [/\blatin|reggaeton\b/i, "Latin"],
  [/\bhouse\b/i, "House"],
  [/\btechno\b/i, "Techno"],
  [/\bdubstep\b/i, "Dubstep"],
  [/\bjersey club\b/i, "Jersey Club"],
  [/\bdrum ?(and|&|n) ?bass|dnb\b/i, "Drum & Bass"],
  [/\bambient\b/i, "Ambient"],
  [/\bsoundtrack|score\b/i, "Soundtrack"],
  [/\bacoustic\b/i, "Acoustic"],
  [/\bfunk\b/i, "Funk"],
  [/\belectronic|edm\b/i, "Electronic"],
  [/\bhyperpop\b/i, "Hyperpop"],
  [/\bvaporwave\b/i, "Vaporwave"],
];

/**
 * Songs from Audius for a search: song names and artists match directly, and feelings or genres
 * ("romance", "sad", "r&b", "epic") also pull the most-played tracks tagged with that mood/genre.
 */
async function audiusTracks(q: string, vibe: string | null): Promise<ClipTrack[]> {
  const text = q || "";
  const vibeWords = vibe ? AUDIUS_VIBE[vibe.toLowerCase()] ?? [vibe] : [];
  const probe = `${text} ${vibe ?? ""}`;
  const moods = [...new Set(MOOD_WORDS.filter(([re]) => re.test(probe)).flatMap(([, m]) => m))].slice(0, 3);
  const genres = [...new Set(GENRE_WORDS.filter(([re]) => re.test(probe)).map(([, g]) => g))].slice(0, 2);
  const calls: Array<Promise<AudiusTrack[]>> = [];
  // Exact words (song names, artists, "phonk"…): best matches, and the popular ones.
  for (const query of text ? [text] : vibeWords) {
    calls.push(audius("/tracks/search", { query, limit: "40" }));
    calls.push(audius("/tracks/search", { query, limit: "40", sort_method: "popular" }));
  }
  // Feelings: the most-played tracks tagged with each mood (in the genre too, if one was named).
  for (const mood of moods) {
    calls.push(audius("/tracks/search", { query: "", mood, sort_method: "popular", limit: "40" }));
    for (const genre of genres) calls.push(audius("/tracks/search", { query: "", mood, genre, sort_method: "popular", limit: "30" }));
  }
  // Genres: what's trending in them now and all time.
  for (const genre of genres) {
    calls.push(audius("/tracks/trending", { genre, time: "month" }));
    calls.push(audius("/tracks/trending", { genre, time: "allTime" }));
  }
  if (!calls.length) calls.push(audius("/tracks/trending", { time: "week" }));
  const lists = await Promise.all(calls.map((c) => c.catch(() => [] as AudiusTrack[])));
  const seen = new Set<string>();
  const words = text.toLowerCase().split(/\s+/).filter((w) => w.length > 2 && !MOOD_WORDS.some(([re]) => re.test(w)) && !GENRE_WORDS.some(([re]) => re.test(w)));
  const nameMatch = (t: AudiusTrack) => words.length > 0 && words.every((w) => `${t.title} ${t.user?.name ?? ""}`.toLowerCase().includes(w));
  return lists
    .flat()
    .filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)))
    .sort((a, b) => Number(nameMatch(b)) - Number(nameMatch(a)) || (b.play_count ?? 0) - (a.play_count ?? 0))
    .map(fromAudius)
    .filter((t): t is ClipTrack => !!t);
}

/**
 * Royalty-free songs from Jamendo. A vibe (phonk, lo-fi…) searches titles and descriptions first,
 * where producers actually write "phonk" or "slowed", then fills in from Jamendo's own tags.
 */
export async function searchTracks(q: string, vibe?: string): Promise<{ tracks: ClipTrack[]; configured: boolean }> {
  const text = q.trim().slice(0, 80);
  const v = vibe && /^[a-z0-9+ &-]{2,40}$/i.test(vibe) ? vibe : null;
  const id = process.env.JAMENDO_CLIENT_ID;
  // Audius first (bigger, closer to what people edit to), Jamendo after as a backup.
  const [fromA, fromJ] = await Promise.all([audiusTracks(text, v).catch(() => []), id ? jamendoTracks(id, text, v) : Promise.resolve([])]);
  const seen = new Set<string>();
  const tracks = [...fromA.slice(0, 60), ...fromJ].filter((t) => (seen.has(t.audio) ? false : (seen.add(t.audio), true)));
  return { configured: true, tracks: tracks.slice(0, 70) };
}

async function jamendoTracks(id: string, text: string, v: string | null): Promise<ClipTrack[]> {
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
    tracks.push({ id: t.id, name: unescapeHtml(t.name), artist: unescapeHtml(t.artist_name), audio: t.audio, image: t.image || null, share_url: t.shareurl, license_url: t.license_ccurl ?? null, source: "jamendo" });
  }
  return tracks.slice(0, 20);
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
    t && typeof t.audio === "string" && TRACK_URL.test(t.audio)
      ? { id: clean(t.id, 20), name: clean(t.name, 120), artist: clean(t.artist, 120), audio: t.audio, image: typeof t.image === "string" && t.image.startsWith("https://") ? t.image : null, share_url: clean(t.share_url, 300), license_url: t.license_url ? clean(t.license_url, 300) : null, source: trackSource(t) }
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
