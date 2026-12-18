import { getUpcomingPosterMovies } from "./movie.service";
import { getTrailerUrl } from "./movie-detail.service";

export interface TrailerCard {
  movieId: string;
  title: string;
  releaseDate: string | null;
  youtubeId: string;
  rank: number;
}

/** YouTube id from an embed or watch URL; null for anything else. */
function youtubeIdOf(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    if (host === "youtu.be") return u.pathname.slice(1) || null;
    if (host !== "youtube.com" && host !== "youtube-nocookie.com") return null;
    if (u.pathname.startsWith("/embed/")) return u.pathname.split("/")[2] || null;
    return u.searchParams.get("v");
  } catch {
    return null;
  }
}

/** Trailers for the most anticipated upcoming movies (draft-pool order). */
export async function getUpcomingTrailers(limit = 8): Promise<TrailerCard[]> {
  const movies = await getUpcomingPosterMovies(limit * 2).catch(() => []);
  const withTrailers = await Promise.all(
    movies.map(async (m, i) => ({ m, rank: i + 1, id: youtubeIdOf(await getTrailerUrl(m).catch(() => null)) }))
  );
  return withTrailers
    .filter((t): t is { m: (typeof movies)[number]; rank: number; id: string } => Boolean(t.id))
    .slice(0, limit)
    .map(({ m, rank, id }) => ({ movieId: m.id, title: m.title, releaseDate: m.release_date, youtubeId: id, rank }));
}
