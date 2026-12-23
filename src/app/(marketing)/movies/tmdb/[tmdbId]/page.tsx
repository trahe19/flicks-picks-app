import { notFound, redirect } from "next/navigation";
import { ensureMovieFromTmdb } from "@/services/movie-import.service";

/** Opens any movie by its TMDB id, adding it to the catalog the first time someone opens it. */
export default async function TmdbMoviePage({ params }: { params: Promise<{ tmdbId: string }> }) {
  const tmdbId = Number((await params).tmdbId);
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) notFound();
  const id = await ensureMovieFromTmdb(tmdbId).catch(() => null);
  if (!id) notFound();
  redirect(`/movies/${id}`);
}
