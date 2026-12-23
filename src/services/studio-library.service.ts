/**
 * Studio library: saved clips (the part of a video you trimmed, with speed and effects) and saved
 * songs/sounds, plus "Popular" clips: what's being used in FlicksPicks edits, topped up with the
 * most-watched new movie clips on YouTube. SERVER-ONLY.
 */
import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { TRACK_URL, type ClipTrack } from "@/services/clip.service";
import type { EditSegment } from "@/services/studio.service";

// studio_saved / lobby_posts aren't in the generated types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => createAdminClient() as unknown as { from: (t: string) => any };
const clean = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n) : "");
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

export interface SavedItem {
  id: string;
  kind: "clip" | "sound";
  clip?: EditSegment;
  sound?: ClipTrack;
  created_at: string;
}
export const MAX_SAVED = 200;

function cleanClip(v: unknown, userId: string): EditSegment | null {
  const s = v as Partial<EditSegment> | null;
  if (!s || typeof s.key !== "string" || !s.key) return null;
  const upload = s.kind === "upload";
  if (upload) {
    const prefix = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/studio-video/${userId}/`;
    if (typeof s.url !== "string" || !s.url.startsWith(prefix) || s.url.includes("..")) return null;
  } else if (!/^[\w-]{6,20}$/.test(s.key)) return null;
  const start = Math.round(num(s.start, 0, 36000, 0) * 10) / 10;
  const end = Math.max(start + 0.5, Math.round(num(s.end, 0, 36000, start + 3) * 10) / 10);
  return {
    tmdb_id: Number(s.tmdb_id) || 0,
    movie_title: clean(s.movie_title, 120) || "Clip",
    key: s.key.slice(0, 60),
    start,
    end,
    speed: num(s.speed, 0.25, 3, 1),
    ...(upload ? { kind: "upload" as const, url: s.url } : {}),
    ...(typeof s.thumb === "string" && s.thumb.startsWith("data:image/jpeg;base64,") && s.thumb.length < 60_000 ? { thumb: s.thumb } : {}),
    ...(typeof s.dur === "number" && s.dur > 0 ? { dur: Math.round(s.dur) } : {}),
    ...(s.fx && typeof s.fx === "object" ? { fx: s.fx } : {}),
  };
}

function cleanSound(v: unknown): ClipTrack | null {
  const t = v as Partial<ClipTrack> | null;
  if (!t || typeof t.audio !== "string" || !TRACK_URL.test(t.audio)) return null;
  return {
    id: clean(t.id, 20),
    name: clean(t.name, 120) || "Sound",
    artist: clean(t.artist, 120),
    audio: t.audio,
    image: typeof t.image === "string" && t.image.startsWith("https://") ? t.image : null,
    share_url: clean(t.share_url, 300),
    license_url: t.license_url ? clean(t.license_url, 300) : null,
    ...(t.source ? { source: t.source } : {}),
  };
}

export async function listSaved(userId: string): Promise<SavedItem[]> {
  const { data, error } = await db().from("studio_saved").select("id, kind, data, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(MAX_SAVED);
  if (error) throw new Error("Saving clips and songs is almost ready.");
  return ((data ?? []) as Array<{ id: string; kind: "clip" | "sound"; data: unknown; created_at: string }>).map((r) =>
    r.kind === "clip" ? { id: r.id, kind: "clip", clip: r.data as EditSegment, created_at: r.created_at } : { id: r.id, kind: "sound", sound: r.data as ClipTrack, created_at: r.created_at },
  );
}

export async function saveItem(userId: string, kind: "clip" | "sound", value: unknown): Promise<SavedItem> {
  const data = kind === "clip" ? cleanClip(value, userId) : cleanSound(value);
  if (!data) throw new Error(kind === "clip" ? "That clip can't be saved." : "That sound can't be saved.");
  const { count } = await db().from("studio_saved").select("id", { count: "exact", head: true }).eq("user_id", userId);
  if ((count ?? 0) >= MAX_SAVED) throw new Error(`You've saved ${MAX_SAVED} things. Remove some first.`);
  // Same song twice: keep one.
  if (kind === "sound") await db().from("studio_saved").delete().eq("user_id", userId).eq("kind", "sound").eq("data->>audio", (data as ClipTrack).audio);
  const { data: row, error } = await db().from("studio_saved").insert({ user_id: userId, kind, data }).select("id, created_at").single();
  if (error) throw new Error(/relation|does not exist/i.test(error.message) ? "Saving clips and songs is almost ready." : error.message);
  return kind === "clip" ? { id: row.id, kind, clip: data as EditSegment, created_at: row.created_at } : { id: row.id, kind, sound: data as ClipTrack, created_at: row.created_at };
}

export async function deleteSaved(userId: string, id: string): Promise<void> {
  await db().from("studio_saved").delete().eq("user_id", userId).eq("id", id);
}

export interface PopularClip {
  key: string;
  title: string;
  movie_title: string;
  tmdb_id: number;
  /** "On FlicksPicks" (used in members' edits) or "Trending" (most-watched on YouTube). */
  source: "flickspicks" | "youtube";
  uses?: number;
}

/** Clips used most in FlicksPicks edits over the last 60 days. */
const popularHere = unstable_cache(
  async (): Promise<PopularClip[]> => {
    const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
    const { data } = await db().from("lobby_posts").select("data").eq("game", "edit").gte("created_at", since).limit(2000);
    const count = new Map<string, PopularClip>();
    for (const row of (data ?? []) as Array<{ data: { segments?: EditSegment[] } | null }>) {
      const seen = new Set<string>();
      for (const s of row.data?.segments ?? []) {
        if (s.kind === "upload" || seen.has(s.key)) continue;
        seen.add(s.key);
        const c = count.get(s.key) ?? { key: s.key, title: s.movie_title, movie_title: s.movie_title, tmdb_id: Number(s.tmdb_id) || 0, source: "flickspicks" as const, uses: 0 };
        c.uses = (c.uses ?? 0) + 1;
        count.set(s.key, c);
      }
    }
    return [...count.values()].filter((c) => (c.uses ?? 0) >= 2).sort((a, b) => (b.uses ?? 0) - (a.uses ?? 0)).slice(0, 12);
  },
  ["studio-popular-here-v1"],
  { revalidate: 3600 },
);

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
/** "Dune: Part Two (2024) - The Worm Ride Scene | Movieclips" → movie "Dune: Part Two", scene "The Worm Ride". */
function splitTitle(t: string): { movie: string; scene: string } {
  const x = decode(t).replace(/\s*\|\s*Movieclips.*$/i, "");
  const m = /^(.*?)\s*\((\d{4})\)\s*-\s*(.+)$/.exec(x);
  return m ? { movie: m[1].trim(), scene: m[3].replace(/\s+Scene$/i, "").trim() } : { movie: x.split(" - ")[0].trim(), scene: x };
}

/** The most-watched movie clips posted this month (Movieclips, the official clips channel). One search a day. */
async function popularOnYoutube(): Promise<PopularClip[]> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return [];
  const url = new URL("https://www.googleapis.com/youtube/v3/search");
  url.searchParams.set("key", key);
  url.searchParams.set("part", "snippet");
  url.searchParams.set("type", "video");
  url.searchParams.set("channelId", "UC3gNmTGu-TTbFPpfSs5kNkg");
  url.searchParams.set("order", "viewCount");
  url.searchParams.set("maxResults", "24");
  url.searchParams.set("videoEmbeddable", "true");
  url.searchParams.set("publishedAfter", new Date(Date.now() - 45 * 86_400_000).toISOString().slice(0, 10) + "T00:00:00Z");
  const res = await fetch(url.toString(), { next: { revalidate: 86400 } }).catch(() => null);
  if (!res?.ok) return [];
  const data = (await res.json()) as { items?: Array<{ id: { videoId: string }; snippet: { title: string } }> };
  return (data.items ?? []).map((it) => {
    const { movie, scene } = splitTitle(it.snippet.title);
    return { key: it.id.videoId, title: scene, movie_title: movie, tmdb_id: 0, source: "youtube" as const };
  });
}

/** Songs used most in FlicksPicks edits and clips over the last 60 days (2+ uses). */
export const popularSongs = unstable_cache(
  async (): Promise<ClipTrack[]> => {
    const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
    const { data } = await db().from("lobby_posts").select("data").in("game", ["edit", "clip"]).gte("created_at", since).limit(3000);
    const count = new Map<string, { t: ClipTrack; n: number }>();
    for (const row of (data ?? []) as Array<{ data: { music?: { track?: ClipTrack } | null; track?: ClipTrack | null } | null }>) {
      const t = row.data?.music?.track ?? row.data?.track;
      if (!t?.audio || !TRACK_URL.test(t.audio)) continue;
      const c = count.get(t.audio) ?? { t, n: 0 };
      c.n++;
      count.set(t.audio, c);
    }
    return [...count.values()].filter((c) => c.n >= 2).sort((a, b) => b.n - a.n).slice(0, 10).map((c) => c.t);
  },
  ["studio-popular-songs-v1"],
  { revalidate: 3600 },
);

export async function popularClips(): Promise<PopularClip[]> {
  const [here, web] = await Promise.all([popularHere().catch(() => []), popularOnYoutube().catch(() => [])]);
  const keys = new Set(here.map((c) => c.key));
  return [...here, ...web.filter((c) => !keys.has(c.key))].slice(0, 24);
}
