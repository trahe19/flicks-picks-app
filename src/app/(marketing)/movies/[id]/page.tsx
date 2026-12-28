import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { RefreshSoon } from "@/components/movie/detail/RefreshSoon";
import { RecastButton } from "@/components/recast/RecastButton";
import { ClipMaker } from "@/components/clips/ClipMaker";
import { movieVideos } from "@/services/clip.service";
import { getMusicPrefs } from "@/services/music.service";
import { ThemeMusic } from "@/components/ratings/ThemeMusic";
import { Button } from "@/components/ui/button";
import { MovieDetailHero } from "@/components/movie/detail/MovieDetailHero";
import { MovieTrailer } from "@/components/movie/detail/MovieTrailer";
import { MovieCastGrid } from "@/components/movie/detail/MovieCastGrid";
import { MovieFantasyStats } from "@/components/movie/detail/MovieFantasyStats";
import { getMovieDetail } from "@/services/movie-detail.service";
import { refreshMovieStats } from "@/services/catalog.service";
import { getSoundtrack, soundtrackAverage } from "@/services/soundtrack.service";
import { getMovieRatingPanel } from "@/services/ratings.service";
import { WhereToWatch } from "@/components/movie/detail/WhereToWatch";
import { cameosFor } from "@/content/cameos";
import { getRatingDistribution } from "@/services/rating-distribution.service";
import { movieHof } from "@/utils/hall-of-fame";
import { MovieRatingPanel } from "@/components/ratings/MovieRatingPanel";
import { createClient } from "@/lib/supabase/server";
import { isOnWatchlist, isWatched } from "@/services/library.service";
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
  let detail = await getMovieDetail(id);
  if (!detail) notFound();
  const fill = await withStats(id, detail);
  detail = fill.detail;
  const today = new Date().toISOString().slice(0, 10);

  const { movie, anticipationRank, trailerUrl, trailerUrls, credits, studios } = detail;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [panel, distribution, onWatchlist, soundtrack, soundtrackAvg, watched] = await Promise.all([
    getMovieRatingPanel(movie.id, movie.release_date, user?.id ?? null),
    getRatingDistribution(movie.id),
    user ? isOnWatchlist(user.id, movie.id) : Promise.resolve(false),
    soundtrackFor(movie.id),
    soundtrackAverage(movie.id).catch(() => null),
    user ? isWatched(user.id, movie.id).catch(() => false) : Promise.resolve(false),
  ]);
  const [videos, music] = await Promise.all([movieVideos(movie.tmdb_id ?? null).catch(() => []), getMusicPrefs(user?.id ?? null)]);

  return (
    <main className="pb-16">
      {music.autoplay && soundtrack?.preview_url && (
        <ThemeMusic src={soundtrack.preview_url} title={`${movie.title} · ${soundtrack.track_name ?? "Soundtrack"}`} artwork={soundtrack.artwork_url} />
      )}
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
          <WatchlistButton movieId={movie.id} initial={onWatchlist} initialWatched={watched} rated={!!panel.mine} signedIn={!!user} />

          {/* Rating comes first: it's the main thing people do on a movie page. */}
          <MovieRatingPanel soundtrack={soundtrack} soundtrackAvg={soundtrackAvg} movieId={movie.id} panel={panel} signedIn={!!user} distribution={distribution} />

          <MovieTrailer url={trailerUrl} urls={trailerUrls} title={movie.title} poster={movie.backdrop_url ?? movie.poster_url} />
          {videos.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-white/15 p-4">
              <p className="text-sm">
                <span className="font-semibold">Got a favorite moment?</span>{" "}
                <span className="text-muted-foreground">Clip it, set it to music, post it to the Lobby.</span>
              </p>
              <ClipMaker movieId={movie.id} movieTitle={movie.title} videos={videos} signedIn={!!user} />
            </div>
          )}

          <WhereToWatch tmdbId={movie.tmdb_id ?? null} title={movie.title} />

          {movie.overview && (
            <section className="space-y-3">
              <h2 className="text-xl font-bold">Summary</h2>
              <p className="leading-relaxed text-muted-foreground">{movie.overview}</p>
            </section>
          )}

          {credits.cast.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-white/15 p-4">
              <p className="text-sm">
                <span className="font-semibold">Think you could cast it better?</span>{" "}
                <span className="text-muted-foreground">Swap the stars and see what the Lobby says.</span>
              </p>
              <RecastButton movieId={movie.id} movieTitle={movie.title} cast={credits.cast} signedIn={!!user} />
            </div>
          )}

          <MovieCastGrid cast={credits.cast} cameos={cameosFor(movie.title, movie.release_year ?? (movie.release_date ? Number(movie.release_date.slice(0, 4)) : null))} />
        </div>

        <aside className="space-y-4 md:pt-0">
          {fill.pending && (
            <>
              <RefreshSoon />
              <p className="rounded-lg bg-primary/10 px-3 py-2 text-xs text-primary">Loading this movie&apos;s stats for the first time…</p>
            </>
          )}
          <MovieFantasyStats released={!!movie.release_date && movie.release_date <= today} stats={movie.stats} anticipationRank={anticipationRank} points={movie.fantasy_points ?? null} tmdbId={movie.tmdb_id ?? null} imdbId={movie.imdb_id ?? null} year={movie.release_date ? Number(movie.release_date.slice(0, 4)) : null} />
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

/**
 * Older movies may not have their stats loaded yet: fetch them the first time someone looks (one
 * lookup per movie, then saved), so every released movie shows real numbers. Also retries a movie
 * whose earlier lookup came back empty (for example when the daily data limit was hit).
 */
async function withStats(id: string, detail: NonNullable<Awaited<ReturnType<typeof getMovieDetail>>>) {
  const today = new Date().toISOString().slice(0, 10);
  const st = detail.movie.stats;
  const emptyStats = !!st && st.rt_score == null && st.imdb_rating == null && st.box_office_usd == null && Date.now() - new Date(st.updated_at ?? 0).getTime() > 86_400_000;
  if ((st && !emptyStats) || !detail.movie.release_date || detail.movie.release_date > today) return { detail, pending: false };
  // The lookup keeps running after the page is sent (after()), so a slow one still gets saved.
  const job = refreshMovieStats([detail.movie.id]).then((r) => r.refreshed > 0).catch(() => false);
  after(() => job.then(() => undefined));
  const loaded = await Promise.race([job, new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 7000))]);
  if (!loaded) return { detail, pending: true };
  return { detail: (await getMovieDetail(id)) ?? detail, pending: false };
}

/** The soundtrack album, waiting briefly on a first-time lookup (it finishes in the background). */
async function soundtrackFor(movieId: string) {
  const job = getSoundtrack(movieId).catch(() => null);
  after(() => job.then(() => undefined));
  return Promise.race([job, new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500))]);
}
