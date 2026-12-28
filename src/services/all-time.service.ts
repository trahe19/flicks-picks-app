import { ALL_TIME_MOVIES } from "@/content/all-time-movies";
import { searchMovies as tmdbSearch, searchPeople, tmdbPosterUrl, tmdbProfileUrl } from "@/lib/tmdb/client";
import { USE_MOCK_SUPPORTING_DATA } from "@/lib/flags";
import { unstable_cache } from "next/cache";
import { cache } from "react";

export interface AllTimeLookup {
  poster: string | null;
  tmdbId: number;
}

/**
 * TMDB poster + id for every all-time movie (title + year search). TMDB fetches are
 * cached by Next (1h), so this is cheap after the first load. The id lets every movie
 * on the list link to its page (/film/<tmdbId>, which redirects to /movies/<id> when we track it).
 */
async function buildAllTimeLookup(): Promise<Record<string, AllTimeLookup>> {
  if (USE_MOCK_SUPPORTING_DATA || !process.env.TMDB_TOKEN) return {};
  const out: Record<string, AllTimeLookup> = {};
  const BATCH = 20;
  for (let i = 0; i < ALL_TIME_MOVIES.length; i += BATCH) {
    const batch = ALL_TIME_MOVIES.slice(i, i + BATCH);
    const results = await Promise.allSettled(
      batch.map(async (m) => {
        const title = m.title.replace(/ \(\d{4}\)$/, "");
        const hits = await tmdbSearch(title, m.year);
        const hit = hits.find((h) => h.poster_path) ?? hits[0] ?? null;
        return hit ? ([m.id, { poster: hit.poster_path ? tmdbPosterUrl(hit.poster_path, "w342") : null, tmdbId: hit.id }] as const) : null;
      }),
    );
    for (const r of results) if (r.status === "fulfilled" && r.value) out[r.value[0]] = r.value[1];
  }
  return out;
}

/** About a thousand TMDB searches, so the finished table is saved for a day and read in one go
 * (the Lobby's Arcade cards were spending over a second rebuilding it on every visit). */
const savedLookup = unstable_cache(buildAllTimeLookup, ["all-time-lookup-v1"], { revalidate: 86400 });
export const getAllTimeLookup = cache(async (): Promise<Record<string, AllTimeLookup>> => {
  const saved = await savedLookup();
  // An empty table (TMDB down) isn't worth keeping; build it fresh next time.
  return Object.keys(saved).length ? saved : buildAllTimeLookup();
});

/** Just the posters (used by the GOAT Draft). */
export async function getAllTimePosters(): Promise<Record<string, string>> {
  const lookup = await getAllTimeLookup();
  return Object.fromEntries(Object.entries(lookup).filter(([, v]) => v.poster).map(([k, v]) => [k, v.poster!]));
}

/** Photo + TMDB id for each name (so All-Time people link to their pages). Cached by TMDB fetch. */
export async function getPeoplePhotos(names: string[]): Promise<Record<string, { photo: string | null; tmdbId: number }>> {
  if (USE_MOCK_SUPPORTING_DATA || !process.env.TMDB_TOKEN) return {};
  const out: Record<string, { photo: string | null; tmdbId: number }> = {};
  for (let i = 0; i < names.length; i += 20) {
    const results = await Promise.allSettled(
      names.slice(i, i + 20).map(async (n) => {
        const hit = (await searchPeople(n)).sort((a, b) => b.popularity - a.popularity)[0];
        return hit ? ([n, { photo: hit.profile_path ? tmdbProfileUrl(hit.profile_path) : null, tmdbId: hit.id }] as const) : null;
      }),
    );
    for (const r of results) if (r.status === "fulfilled" && r.value) out[r.value[0]] = r.value[1];
  }
  return out;
}
