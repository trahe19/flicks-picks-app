// Admin-only endpoint: enriches a movie record from TMDB + OMDB + YouTube
// POST /api/movies/enrich  { tmdb_id: number }

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getProfileById } from "@/services/auth.service";
import { getMovieDetails, getMovieVideos, findTrailerUrl, tmdbPosterUrl } from "@/lib/tmdb/client";
import { getMovieByImdbId, parseBoxOffice, parseAwards, extractRtScore } from "@/lib/omdb/client";
import { searchTrailer } from "@/lib/youtube/client";
import { upsertMovieStats } from "@/services/movie.service";
import { z } from "zod";

const schema = z.object({ tmdb_id: z.number().int() });

// Without generated Supabase types the table shape infers as never; use local types.
type MovieRecord = { id: string; title: string };

export async function POST(request: Request) {
  if (process.env.NEXT_PUBLIC_USE_MOCK_DATA === "true") {
    return NextResponse.json({ message: "Mock mode — enrichment skipped" });
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const profile = await getProfileById(user.id);
  if (!profile?.is_admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json();
  const result = schema.safeParse(body);
  if (!result.success) return NextResponse.json({ error: result.error.flatten() }, { status: 422 });

  const { tmdb_id } = result.data;

  // Fetch from TMDB
  const details = await getMovieDetails(tmdb_id);
  const videos = await getMovieVideos(tmdb_id);
  let trailerUrl = findTrailerUrl(videos);

  // Fallback to YouTube
  if (!trailerUrl) {
    trailerUrl = await searchTrailer(details.title, parseInt(details.release_date?.slice(0, 4) ?? "", 10));
  }

  // Upsert movie row
  const { data: movie, error: movieError } = await (supabase
    .from("movies")
    .upsert({
      tmdb_id,
      imdb_id: details.imdb_id,
      title: details.title,
      release_year: details.release_date ? parseInt(details.release_date.slice(0, 4), 10) : null,
      release_date: details.release_date || null,
      poster_url: details.poster_path ? tmdbPosterUrl(details.poster_path) : null,
      backdrop_url: details.backdrop_path ? tmdbPosterUrl(details.backdrop_path, "original") : null,
      trailer_url: trailerUrl,
      overview: details.overview,
      genres: details.genres.map((g) => g.name),
      runtime_minutes: details.runtime,
    } as never)
    .select()
    .single() as unknown as Promise<{ data: MovieRecord | null; error: { message: string } | null }>);

  if (movieError || !movie) {
    return NextResponse.json({ error: "Failed to upsert movie" }, { status: 500 });
  }

  // Enrich stats from OMDB
  if (details.imdb_id) {
    const omdb = await getMovieByImdbId(details.imdb_id);
    if (omdb) {
      const { wins, nominations } = parseAwards(omdb.Awards);
      const rtScore = extractRtScore(omdb.Ratings);
      const metaScore = omdb.Metascore !== "N/A" ? parseInt(omdb.Metascore, 10) : null;
      const imdbRating = omdb.imdbRating !== "N/A" ? parseFloat(omdb.imdbRating) : null;
      const boxOffice = parseBoxOffice(omdb.BoxOffice);

      await upsertMovieStats(movie.id, {
        box_office_usd: boxOffice,
        budget_usd: details.budget || null,
        award_wins: wins,
        award_nominations: nominations,
        rt_score: rtScore,
        meta_score: isNaN(metaScore ?? NaN) ? null : metaScore,
        imdb_rating: imdbRating,
      });
    }
  }

  return NextResponse.json({ movie_id: movie.id, title: movie.title });
}
