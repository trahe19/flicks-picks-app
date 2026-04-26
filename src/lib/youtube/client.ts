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
