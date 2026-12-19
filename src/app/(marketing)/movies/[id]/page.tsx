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
import { MovieRatingPanel } from "@/components/ratings/MovieRatingPanel";
import { ScoreBadge } from "@/components/ratings/ScoreBadge";
import { createClient } from "@/lib/supabase/server";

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
  const panel = await getMovieRatingPanel(movie.id, movie.release_date, user?.id ?? null);

  return (
    <main className="pb-16">
      <MovieDetailHero
        movie={movie}
        anticipationRank={anticipationRank}
        directors={credits.directors}
        studios={studios}
      />

      <div className="mx-auto grid max-w-5xl gap-10 px-4 md:grid-cols-[1fr_280px]">
        <div className="min-w-0 space-y-10">
          <MovieTrailer url={trailerUrl} title={movie.title} />

          {movie.overview && (
            <section className="space-y-3">
              <h2 className="text-xl font-bold">Summary</h2>
              <p className="leading-relaxed text-muted-foreground">{movie.overview}</p>
            </section>
          )}

          <MovieRatingPanel movieId={movie.id} panel={panel} signedIn={!!user} />

          <MovieCastGrid cast={credits.cast} />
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
          <div className="rounded-xl border border-cyan-300/30 bg-cyan-300/5 p-5 text-center">
            <p className="mb-3 text-sm">Want {movie.title} on your roster?</p>
            <Button
              asChild
              className="w-full cinematic-glow bg-linear-to-r from-[oklch(0.55_0.24_252)] to-[oklch(0.82_0.18_200)] text-[oklch(0.06_0_0)] border-transparent font-semibold"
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
