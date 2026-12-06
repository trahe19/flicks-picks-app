import { heroMovies } from "@/lib/hero-movies";
import { HeroMovieCard } from "./HeroMovieCard";

export function FilmStrip() {
  const aurora = heroMovies.find((movie) => movie.id === "aurora");
  const neo = heroMovies.find((movie) => movie.id === "neo-shadows");
  const ember = heroMovies.find((movie) => movie.id === "ember-fall");
  const silent = heroMovies.find((movie) => movie.id === "silent-reverie");
  const rift = heroMovies.find((movie) => movie.id === "rift-of-maridian");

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