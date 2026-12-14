import { heroMovies, type HeroMovie } from "@/lib/hero-movies";
import { HeroMovieCard } from "./HeroMovieCard";
import { getUpcomingPosterMovies } from "@/services/movie.service";
import { getCredits } from "@/services/movie-detail.service";

/** Five posters: the season's most anticipated upcoming releases (falls back to artwork). */
async function getStripMovies(): Promise<HeroMovie[]> {
  try {
    const live = await getUpcomingPosterMovies(5);
    if (live.length === 5) {
      // The strip is already the top 5 by anticipation, so rank = position.
      const credits = await Promise.all(live.map((m) => getCredits(m.tmdb_id, 3)));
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
  return ["neo-shadows", "ember-fall", "aurora", "silent-reverie", "rift-of-maridian"]
    .map((id) => heroMovies.find((m) => m.id === id))
    .filter((m): m is HeroMovie => Boolean(m));
}

export async function FilmStrip() {
  const strip = await getStripMovies();
  // Most anticipated sits in the featured middle slot
  const [aurora, neo, silent, ember, rift] =
    strip[0]?.posterSrc.startsWith("/hero-posters") ? [strip[2], strip[0], strip[3], strip[1], strip[4]] : strip;

  if (!aurora || !neo || !ember || !silent || !rift) return null;

  return (
    <section className="relative mx-auto mt-16 flex w-full max-w-5xl items-center justify-center px-4">
      {/* <div className="absolute left-1/2 top-1/2 h-80 w-[42rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-300/20 blur-2xl" />
      <div className="absolute left-1/2 top-1/2 h-56 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/15 blur-xl" />

      <div className="absolute left-1/2 top-1/2 hidden h-52 w-[46rem] -translate-x-1/2 -translate-y-1/2 rounded-[2rem] border border-cyan-100/30 bg-cyan-300/[0.03] shadow-[0_0_45px_rgba(34,211,238,0.28),inset_0_0_28px_rgba(255,255,255,0.08)] md:block" />

      <div className="absolute left-1/2 top-[calc(50%-7rem)] hidden w-[46rem] -translate-x-1/2 items-center justify-between px-4 md:flex">
        {Array.from({ length: 18 }).map((_, index) => (
          <span
            key={`top-${index}`}
            className="h-4 w-5 rounded-sm border border-cyan-100/45 bg-white/10 shadow-[0_0_10px_rgba(255,255,255,0.25)]"
          />
        ))}
      </div>

      <div className="absolute left-1/2 top-[calc(50%+6rem)] hidden w-[46rem] -translate-x-1/2 items-center justify-between px-4 md:flex">
        {Array.from({ length: 18 }).map((_, index) => (
          <span
            key={`bottom-${index}`}
            className="h-4 w-5 rounded-sm border border-cyan-100/45 bg-white/10 shadow-[0_0_10px_rgba(255,255,255,0.25)]"
          />
        ))}
      </div> */}

      <div className="relative flex items-center justify-center gap-3 md:gap-6">
        <HeroMovieCard movie={neo} position="left" />
        <HeroMovieCard movie={ember} position="left" />

        <div className="relative z-30">
          <div className="absolute -inset-10 rounded-full bg-white/20 blur-3xl" />
          <div className="absolute -inset-8 rounded-full bg-cyan-300/30 blur-3xl" />
          <HeroMovieCard movie={aurora} featured />
        </div>

        <HeroMovieCard movie={silent} position="right" />
        <HeroMovieCard movie={rift} position="right" />
      </div>

      <div className="pointer-events-none absolute -bottom-16 h-24 w-3/4 rounded-full bg-cyan-300/10 blur-3xl" />
    </section>
  );
}