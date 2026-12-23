// YouTube Data API v3 — server-side only. Used as a fallback for trailer lookup.
// TMDB video endpoints are preferred; this is only used when TMDB has no trailer.

const BASE_URL = "https://www.googleapis.com/youtube/v3";

export async function searchTrailer(movieTitle: string, year?: number): Promise<string | null> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return null;

  const query = year
    ? `${movieTitle} ${year} official trailer`
    : `${movieTitle} official trailer`;

  const url = new URL(`${BASE_URL}/search`);
  url.searchParams.set("key", apiKey);
  url.searchParams.set("q", query);
  url.searchParams.set("part", "snippet");
  url.searchParams.set("type", "video");
  url.searchParams.set("maxResults", "1");
  url.searchParams.set("videoEmbeddable", "true");

  const res = await fetch(url.toString(), { next: { revalidate: 86400 } });
  if (!res.ok) return null;

  const data = await res.json() as YoutubeSearchResponse;
  const videoId = data.items?.[0]?.id?.videoId;
  return videoId ? `https://www.youtube.com/embed/${videoId}` : null;
}

interface YoutubeSearchResponse {
  items?: Array<{
    id: { videoId: string };
    snippet: { title: string; channelTitle: string };
  }>;
}

export class SceneSearchError extends Error {
  constructor(public kind: "quota" | "key" | "other", message: string) {
    super(message);
  }
}

export interface YoutubeScene {
  key: string;
  title: string;
  channel: string;
}

const OFFICIAL = /movieclips|official|pictures|studios|entertainment|warner|universal|disney|pixar|marvel|sony|paramount|lionsgate|a24|netflix|focus|searchlight|mgm|fandango|hbo|prime video|apple tv|dreamworks|illumination|neon/i;

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

/**
 * Embeddable YouTube videos for a scene search ("Titanic final scene"). Official studio and
 * Movieclips channels come first. Each search costs quota, so identical searches are cached a day.
 * Returns null when no API key is set.
 */
export async function searchScenes(query: string): Promise<YoutubeScene[] | null> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return null;
  const url = new URL(`${BASE_URL}/search`);
  url.searchParams.set("key", apiKey);
  url.searchParams.set("q", query);
  url.searchParams.set("part", "snippet");
  url.searchParams.set("type", "video");
  url.searchParams.set("maxResults", "15");
  url.searchParams.set("videoEmbeddable", "true");
  url.searchParams.set("safeSearch", "moderate");
  url.searchParams.set("regionCode", "US");
  const res = await fetch(url.toString(), { next: { revalidate: 86400 } });
  if (!res.ok) {
    // Surface why (bad key, API off, out of quota) instead of looking like "no results".
    const err = (await res.json().catch(() => null)) as { error?: { message?: string; errors?: Array<{ reason?: string }> } } | null;
    const reason = err?.error?.errors?.[0]?.reason ?? "";
    throw new SceneSearchError(
      /quota/i.test(reason) ? "quota" : /keyInvalid|badRequest|forbidden|accessNotConfigured|API_KEY/i.test(reason + (err?.error?.message ?? "")) ? "key" : "other",
      err?.error?.message ?? `YouTube error ${res.status}`,
    );
  }
  const data = (await res.json()) as YoutubeSearchResponse;
  return (data.items ?? [])
    .filter((i) => /^[\w-]{11}$/.test(i.id?.videoId ?? ""))
    .map((i) => ({ key: i.id.videoId, title: decode(i.snippet.title), channel: decode(i.snippet.channelTitle) }))
    .sort((a, b) => Number(OFFICIAL.test(b.channel)) - Number(OFFICIAL.test(a.channel)));
}

/** Which of these video ids are public and allowed to play embedded. */
export async function embeddableIds(ids: string[]): Promise<Set<string>> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  const clean = ids.filter((id) => /^[\w-]{11}$/.test(id)).slice(0, 50);
  if (!apiKey || !clean.length) return new Set();
  const url = new URL(`${BASE_URL}/videos`);
  url.searchParams.set("key", apiKey);
  url.searchParams.set("id", clean.join(","));
  url.searchParams.set("part", "status");
  const res = await fetch(url.toString(), { cache: "no-store" });
  if (!res.ok) return new Set();
  const data = (await res.json()) as { items?: Array<{ id: string; status?: { embeddable?: boolean; privacyStatus?: string } }> };
  return new Set((data.items ?? []).filter((v) => v.status?.embeddable && v.status.privacyStatus === "public").map((v) => v.id));
}
