/**
 * Stills to dress up a rating post: the movie's most popular stills, or for a performance, stills
 * of that actor (or director) from that movie. TMDB images only. SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { getMovieImages, getPersonTaggedImages, tmdbImageUrl, type TmdbImage } from "@/lib/tmdb/client";

const MAX = 18;
const byPopularity = (a: TmdbImage, b: TmdbImage) => b.vote_average - a.vote_average || b.width - a.width;

/** Wide stills (largest first) as image URLs, for a movie or a person in it. */
export async function getStills(movieId: string, personId?: string | null): Promise<string[]> {
  const admin = createAdminClient();
  const [{ data: movie }, { data: person }] = await Promise.all([
    admin.from("movies").select("tmdb_id").eq("id", movieId).maybeSingle(),
    personId ? admin.from("people").select("tmdb_id").eq("id", personId).maybeSingle() : Promise.resolve({ data: null as { tmdb_id: number | null } | null }),
  ]);
  if (!movie?.tmdb_id) return [];
  const urls: string[] = [];
  // A performance: stills TMDB has tagged with this person, from this movie, first.
  if (person?.tmdb_id) {
    const tagged = await getPersonTaggedImages(person.tmdb_id).catch(() => []);
    for (const t of tagged.filter((x) => x.media?.id === movie.tmdb_id && x.width >= x.height).sort(byPopularity)) {
      urls.push(tmdbImageUrl(t.file_path, "w780"));
    }
  }
  // Then the movie's own stills (textless first: no title lettering over the picture).
  const { backdrops } = await getMovieImages(movie.tmdb_id).catch(() => ({ backdrops: [] as TmdbImage[] }));
  const sorted = [...backdrops].sort((a, b) => Number(a.iso_639_1 !== null) - Number(b.iso_639_1 !== null) || byPopularity(a, b));
  for (const b of sorted) urls.push(tmdbImageUrl(b.file_path, "w780"));
  return [...new Set(urls)].slice(0, MAX);
}

/** Only TMDB image URLs can be saved as a post's still. */
export function isStillUrl(url: string): boolean {
  return /^https:\/\/image\.tmdb\.org\/t\/p\/w\d+\/[A-Za-z0-9_-]+\.(jpg|png|webp)$/.test(url);
}
