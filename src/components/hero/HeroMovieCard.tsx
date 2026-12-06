import Image from "next/image";
import type { HeroMovie } from "@/lib/hero-movies";

type HeroMovieCardProps = {
  movie: HeroMovie;
  featured?: boolean;
  position?: "left" | "right" | "center";
};

export function HeroMovieCard({
  movie,
  featured = false,
  position = "center",
}: HeroMovieCardProps) {
  const rotation =
    position === "left"
      ? "rotate-0"
      : position === "right"
        ? "rotate-0"
        : "rotate-0";

  return (
    <article
      className={[
        "group relative aspect-2/3 overflow-hidden rounded-lg border bg-black transition-all duration-500",
        "border-cyan-100/35 shadow-[0_0_22px_rgba(34,211,238,0.28)]",
        featured
          ? "z-30 w-56 scale-110 border-cyan-100/80 shadow-[0_0_45px_rgba(255,255,255,0.35),0_0_70px_rgba(34,211,238,0.45)]"
          : "z-10 w-40 opacity-90 brightness-90 hover:opacity-100 hover:brightness-100 md:w-44",
        rotation,
        "hover:z-40 hover:-translate-y-3 hover:scale-110",
      ].join(" ")}
    >
      <Image
        src={movie.posterSrc}
        alt={`${movie.title} poster`}
        fill
        priority={featured}
        sizes={featured ? "224px" : "176px"}
        className="object-cover"
      />

      <div className="absolute inset-0 bg-linear-to-t from-black/55 via-black/5 to-transparent" />

      <div className="pointer-events-none absolute inset-0 rounded-lg ring-1 ring-inset ring-white/35" />

      <div className="pointer-events-none absolute -inset-px rounded-lg opacity-80 shadow-[inset_0_0_18px_rgba(255,255,255,0.35),inset_0_0_32px_rgba(34,211,238,0.25)]" />

      {/* <div className="absolute inset-x-0 bottom-0 p-3">
        <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-[0.18em] text-cyan-200/90">
          <span>{movie.genre}</span>
          <span>{movie.rating}</span>
        </div>

        <div className="mt-1 flex items-center justify-between text-[9px] font-bold uppercase tracking-[0.16em] text-white/80">
          <span>RT {movie.rating}%</span>
          <span>{movie.status}</span>
        </div>
      </div> */}
    </article>
  );
}