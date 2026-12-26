/**
 * GIPHY search, run in the browser (GIPHY requires searches to come from the app itself). Results
 * are official GIFs as small MP4 files, used as moving shots in Studio edits. Every place that uses
 * GIPHY shows "Powered by GIPHY" (their rule), and their media URLs are used exactly as returned.
 */
export const GIPHY_KEY = process.env.NEXT_PUBLIC_GIPHY_API_KEY ?? "";

export interface GiphyItem {
  id: string;
  title: string;
  /** Who posted it on GIPHY (the studio's channel for official content). */
  credit: string;
  /** The clip itself (MP4), as returned. */
  mp4: string;
  /** Small moving preview for the picker grid (MP4). */
  preview: string;
  /** A still frame. */
  still: string;
  width: number;
  height: number;
}

interface GiphyRaw {
  id: string;
  title?: string;
  username?: string;
  user?: { display_name?: string; username?: string };
  images: Record<string, { url?: string; mp4?: string; width?: string; height?: string } | undefined>;
}

const toItem = (g: GiphyRaw): GiphyItem | null => {
  const mp4 = g.images.original?.mp4 ?? g.images.original_mp4?.mp4;
  if (!mp4) return null;
  return {
    id: g.id,
    title: (g.title ?? "").replace(/\s+GIF.*$/i, "").trim() || "GIPHY clip",
    credit: g.user?.display_name || g.username || g.user?.username || "GIPHY",
    mp4,
    preview: g.images.fixed_width?.mp4 ?? g.images.preview?.mp4 ?? mp4,
    still: g.images.fixed_width_still?.url ?? g.images.original_still?.url ?? "",
    width: Number(g.images.original?.width) || 480,
    height: Number(g.images.original?.height) || 270,
  };
};

/** Search official GIFs (or the day's trending ones with an empty query). */
export async function searchGiphy(q: string, offset = 0): Promise<{ items: GiphyItem[]; more: boolean }> {
  if (!GIPHY_KEY) return { items: [], more: false };
  const params = new URLSearchParams({ api_key: GIPHY_KEY, limit: "24", offset: String(offset), rating: "pg-13", lang: "en" });
  if (q.trim()) params.set("q", q.trim().slice(0, 50));
  const url = `https://api.giphy.com/v1/gifs/${q.trim() ? "search" : "trending"}?${params}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("GIPHY search isn't working right now.");
  const d = (await res.json()) as { data: GiphyRaw[]; pagination?: { total_count: number; count: number; offset: number } };
  const items = d.data.map(toItem).filter((x): x is GiphyItem => !!x);
  const p = d.pagination;
  return { items, more: !!p && p.offset + p.count < p.total_count };
}

/** GIPHY media URLs a shot may use (kept exactly as GIPHY returned them, query included). */
export const GIPHY_MP4 = /^https:\/\/media[0-9]*\.giphy\.com\/media\/[A-Za-z0-9._\-/]+\.mp4(\?[A-Za-z0-9=&._\-%]*)?$/;
