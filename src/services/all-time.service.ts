import { ALL_TIME_MOVIES } from "@/content/all-time-movies";
import { searchMovies as tmdbSearch, tmdbPosterUrl } from "@/lib/tmdb/client";
import { USE_MOCK_SUPPORTING_DATA } from "@/lib/flags";

/**
 * Poster URLs for the all-time movie list, looked up on TMDB by title + year.
 * TMDB fetches are cached by Next (1h), so this is cheap after the first load.
 * Missing posters just fall back to a styled title card in the UI.
 */
export async function getAllTimePosters(): Promise<Record<string, string>> {
  if (USE_MOCK_SUPPORTING_DATA || !process.env.TMDB_TOKEN) return {};
  const out: Record<string, string> = {};
  const BATCH = 20;
  for (let i = 0; i < ALL_TIME_MOVIES.length; i += BATCH) {
    const batch = ALL_TIME_MOVIES.slice(i, i + BATCH);
    const results = await Promise.allSettled(
      batch.map(async (m) => {
        const title = m.title.replace(/ \(\d{4}\)$/, "");
        const hits = await tmdbSearch(title, m.year);
        const hit = hits.find((h) => h.poster_path) ?? null;
        return hit?.poster_path ? ([m.id, tmdbPosterUrl(hit.poster_path, "w342")] as const) : null;
      }),
    );
    for (const r of results) if (r.status === "fulfilled" && r.value) out[r.value[0]] = r.value[1];
  }
  return out;
}
