import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { MovieDetailHero } from "@/components/movie/detail/MovieDetailHero";
import { MovieTrailer } from "@/components/movie/detail/MovieTrailer";
import { MovieCastGrid } from "@/components/movie/detail/MovieCastGrid";
import { MovieFantasyStats } from "@/components/movie/detail/MovieFantasyStats";
import { getMovieDetail } from "@/services/movie-detail.service";
import { getMovieRatingPanel } from "@/services/ratings.service";
import { RatingsStrip } from "@/components/movie/detail/RatingsStrip";
import { WhereToWatch } from "@/components/movie/detail/WhereToWatch";
import { cameosFor } from "@/content/cameos";
import { getRatingDistribution } from "@/services/rating-distribution.service";
import { movieHof } from "@/utils/hall-of-fame";
import { MovieRatingPanel } from "@/components/ratings/MovieRatingPanel";
import { ScoreBadge } from "@/components/ratings/ScoreBadge";
import { createClient } from "@/lib/supabase/server";
import { isOnWatchlist } from "@/services/library.service";
import { WatchlistButton } from "@/components/ratings/WatchlistButton";

// Public page: anyone can open it from the homepage poster strip.

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const detail = await getMovieDetail(id);
  return { title: detail?.movie.title ?? "Movie not found" };
}

export default async function MoviePage({ params }: Props) {
  const { id } = await params;
  const detail = await getMovieDetail(id);
  if (!detail) notFound();

  const { movie, anticipationRank, trailerUrl, credits, studios } = detail;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [panel, distribution, onWatchlist] = await Promise.all([
    getMovieRatingPanel(movie.id, movie.release_date, user?.id ?? null),
    getRatingDistribution(movie.id),
    user ? isOnWatchlist(user.id, movie.id) : Promise.resolve(false),
  ]);

  return (
    <main className="pb-16">
      <MovieDetailHero
        movie={movie}
        anticipationRank={anticipationRank}
        directors={credits.directors}
        directorPeople={credits.directorPeople}
        hof={movieHof(movie.title, movie.release_year ?? (movie.release_date ? Number(movie.release_date.slice(0, 4)) : null))}
        studios={studios}
      />

      <div className="mx-auto grid max-w-5xl gap-10 px-4 md:grid-cols-[1fr_280px]">
        <div className="min-w-0 space-y-10">
          <WatchlistButton movieId={movie.id} initial={onWatchlist} signedIn={!!user} />

          {/* Rating comes first: it's the main thing people do on a movie page. */}
          <MovieRatingPanel movieId={movie.id} panel={panel} signedIn={!!user} distribution={distribution} />

          <RatingsStrip
            rt={movie.stats?.rt_score ?? null}
            meta={movie.stats?.meta_score ?? null}
            imdb={movie.stats?.imdb_rating != null ? Number(movie.stats.imdb_rating) : null}
            site={panel.site ? { avg: panel.site.avg, count: panel.site.count } : null}
            tmdbId={movie.tmdb_id ?? null}
            imdbId={movie.imdb_id ?? null}
          />

          <MovieTrailer url={trailerUrl} title={movie.title} />

          <WhereToWatch tmdbId={movie.tmdb_id ?? null} title={movie.title} />

          {movie.overview && (
            <section className="space-y-3">
              <h2 className="text-xl font-bold">Summary</h2>
              <p className="leading-relaxed text-muted-foreground">{movie.overview}</p>
            </section>
          )}

          <MovieCastGrid cast={credits.cast} cameos={cameosFor(movie.title, movie.release_year ?? (movie.release_date ? Number(movie.release_date.slice(0, 4)) : null))} />
        </div>

        <aside className="space-y-4 md:pt-0">
          {panel.site && (
            <div className="rounded-xl border p-5 text-center">
              <ScoreBadge avg={panel.site.avg} count={panel.site.count} size="lg" />
              <p className="mt-1 text-xs text-muted-foreground">FlicksPicks score</p>
            </div>
          )}
          <MovieFantasyStats stats={movie.stats} anticipationRank={anticipationRank} />
{!user && (
          <div className="rounded-xl border border-primary/30 bg-primary/5 p-5 text-center">
            <p className="mb-3 text-sm">Want {movie.title} on your roster?</p>
            <Button
              asChild
              className="w-full cinematic-glow bg-primary text-primary-foreground border-transparent font-semibold"
            >
              <Link href="/login">Start Drafting Free</Link>
            </Button>
          </div>
          )}
        </aside>
      </div>
    </main>
  );
}
