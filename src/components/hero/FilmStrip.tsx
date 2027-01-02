import { heroMovies, type HeroMovie } from "@/lib/hero-movies";
import { HeroMovieCard } from "./HeroMovieCard";
import { MarqueeScroller } from "./MarqueeScroller";
import { getUpcomingPosterMovies } from "@/services/movie.service";
import { getCredits } from "@/services/movie-detail.service";

/** How many upcoming releases scroll by on the homepage. */
const STRIP_SIZE = 16;
/** Seconds each poster takes to pass one slot — keeps the speed the same whatever the count. */
const SECONDS_PER_POSTER = 5;

/** The season's most anticipated upcoming releases, in rank order (falls back to artwork). */
async function getStripMovies(): Promise<HeroMovie[]> {
  try {
    const live = await getUpcomingPosterMovies(STRIP_SIZE);
    if (live.length >= 6) {
      // Already sorted by anticipation, so rank = position.
      const credits = await Promise.all(
        live.map((m) => getCredits(m.tmdb_id, 3)),
      );
      return live.map((m, i) => ({
        id: m.id,
        title: m.title,
        genre: m.genres[0] ?? "",
        rating: 0,
        status: "Draft" as const,
        posterSrc: m.poster_url!,
        details: {
          href: `/movies/${m.id}`,
          releaseDate: m.release_date,
          runtimeMinutes: m.runtime_minutes,
          genres: m.genres.slice(0, 2),
          anticipationRank: i + 1,
          topCast: credits[i].cast.map((c) => c.name),
        },
      }));
    }
  } catch {
    // fall through to the bundled artwork
  }
  return [
    "aurora",
    "neo-shadows",
    "ember-fall",
    "silent-reverie",
    "rift-of-maridian",
  ]
    .map((id) => heroMovies.find((m) => m.id === id))
    .filter((m): m is HeroMovie => Boolean(m));
}

/** One copy of the list must be wider than the widest screen, or a gap shows mid-loop. */
const MIN_POSTERS_PER_COPY = 12;

function fillToMinimum(movies: HeroMovie[]): HeroMovie[] {
  if (movies.length === 0) return movies;
  const out: HeroMovie[] = [];
  for (
    let i = 0;
    out.length < Math.max(MIN_POSTERS_PER_COPY, movies.length);
    i++
  ) {
    const m = movies[i % movies.length];
    out.push(i < movies.length ? m : { ...m, id: `${m.id}-repeat-${i}` });
  }
  return out;
}

export async function FilmStrip() {
  const strip = fillToMinimum(await getStripMovies());
  if (strip.length === 0) return null;

  // The list is rendered twice so the loop has no gap. It drifts on its own and can be swiped.

  return (
    <section
      aria-label="Most anticipated upcoming movies"
      className="poster-marquee relative mt-12 w-full [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]"
    >
      <MarqueeScroller
        secondsPerCopy={strip.length * SECONDS_PER_POSTER}
        className="poster-marquee-scroller overflow-x-auto overscroll-x-contain py-10"
      >
        <div className="flex w-max">
          {[0, 1].map((copy) => (
            <ul
              key={copy}
              // The 2nd copy must stay clickable (it's what's on screen half the time),
              // so it's only hidden from screen readers and skipped by Tab.
              aria-hidden={copy === 1 ? true : undefined}
              className="flex shrink-0 gap-4 pr-4 md:gap-6 md:pr-6"
            >
              {strip.map((movie) => (
                <li key={`${copy}-${movie.id}`} className="shrink-0">
                  <HeroMovieCard movie={movie} focusable={copy === 0} />
                </li>
              ))}
            </ul>
          ))}
        </div>
      </MarqueeScroller>

      <div className="pointer-events-none absolute inset-x-0 -bottom-6 mx-auto h-24 w-3/4 rounded-full bg-cyan-300/10 blur-3xl" />
    </section>
  );
}
