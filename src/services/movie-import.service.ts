import { createAdminClient } from "@/lib/supabase/admin";
import { getMovieDetails, tmdbPosterUrl, usTheatricalDate } from "@/lib/tmdb/client";

/**
 * Brings any TMDB movie (e.g. a classic from the FlicksPicks 100) into our movies
 * table so it can be rated like a new release. Only called when someone rates it.
 * Old movies sit outside every season window, so they never enter a draft pool.
 * Returns our movie id. Server-only (service role).
 */
export async function ensureMovieFromTmdb(tmdbId: number): Promise<string> {
  const admin = createAdminClient();
  const { data: existing } = await admin.from("movies").select("id").eq("tmdb_id", tmdbId).maybeSingle();
  if (existing) return existing.id;

  const d = await getMovieDetails(tmdbId);
  const date = usTheatricalDate(d) ?? (d.release_date || null);
  const { data, error } = await admin
    .from("movies")
    .upsert(
      {
        tmdb_id: d.id,
        title: d.title,
        release_date: date,
        release_year: date ? Number(date.slice(0, 4)) : null,
        poster_url: d.poster_path ? tmdbPosterUrl(d.poster_path, "w342") : null,
        backdrop_url: d.backdrop_path ? tmdbPosterUrl(d.backdrop_path, "w500") : null,
        overview: d.overview || null,
        genres: d.genres.map((g) => g.name),
        runtime_minutes: d.runtime ?? null,
        imdb_id: d.imdb_id ?? null,
        popularity: Math.round((d.popularity ?? 0) * 100) / 100,
        original_language: d.original_language ?? null,
        studio: d.production_companies?.[0]?.name ?? null,
        release_checked_at: new Date().toISOString(),
      } as never,
      { onConflict: "tmdb_id" },
    )
    .select("id")
    .single();
  if (error || !data) throw new Error("Couldn't add that movie. Try again.");
  return data.id;
}
