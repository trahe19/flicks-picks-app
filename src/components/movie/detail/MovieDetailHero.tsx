import Image from "next/image";
import Link from "next/link";
import { HallOfFameBadge, HOF_FRAME } from "@/components/brand/HallOfFameBadge";
import type { HofEntry } from "@/utils/hall-of-fame";
import { Building2, Calendar, Clock, Clapperboard, Flame } from "lucide-react";
import type { MovieWithStats } from "@/types";

interface MovieDetailHeroProps {
  movie: MovieWithStats;
  anticipationRank: number | null;
  directors: string[];
  /** With TMDB ids, so each director links to their page. */
  directorPeople?: { tmdbId: number; name: string }[];
  /** Set when the movie is in the All-Time Hall of Fame: gets the gold treatment. */
  hof?: HofEntry | null;
  studios?: string[];
}

function formatDate(iso: string | null) {
  if (!iso) return "Release date TBA";
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function formatRuntime(minutes: number | null) {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

/** Larger TMDB backdrop than the stored w500 one, for a full-width banner. */
function wideBackdrop(url: string | null) {
  return url?.replace("/t/p/w500/", "/t/p/w1280/") ?? null;
}

export function MovieDetailHero({ movie, anticipationRank, directors, directorPeople = [], studios = [], hof = null }: MovieDetailHeroProps) {
  const backdrop = wideBackdrop(movie.backdrop_url);
  const runtime = formatRuntime(movie.runtime_minutes);

  return (
    <section className="relative overflow-hidden">
      {backdrop && (
        <Image src={backdrop} alt="" fill priority className="object-cover opacity-40" sizes="100vw" />
      )}
      <div className="absolute inset-0 bg-linear-to-t from-background via-background/80 to-background/30" />

      <div className="relative mx-auto flex max-w-5xl flex-col gap-8 px-4 py-12 sm:flex-row sm:items-end sm:py-16">
        {movie.poster_url && (
          <div className={`relative aspect-2/3 w-44 shrink-0 overflow-hidden rounded-lg sm:w-56 ${hof ? HOF_FRAME : "border border-white/15 shadow-2xl shadow-black/50"}`}>
            <Image src={movie.poster_url} alt={`${movie.title} poster`} fill priority sizes="224px" className="object-cover" />
          </div>
        )}

        <div className="space-y-4">
          {hof && <HallOfFameBadge entry={hof} />}
          {anticipationRank && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/50 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              <Flame className="size-3.5" />
              #{anticipationRank} Most Anticipated
            </span>
          )}
          <h1 className={`text-3xl font-semibold leading-tight sm:text-5xl ${hof ? "bg-linear-to-r from-amber-200 via-yellow-300 to-amber-400 bg-clip-text text-transparent" : ""}`}>{movie.title}</h1>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Calendar className="size-4" /> {formatDate(movie.release_date)}
            </span>
            {runtime && (
              <span className="flex items-center gap-1.5">
                <Clock className="size-4" /> {runtime}
              </span>
            )}
            {studios.length > 0 && (
              <span className="flex items-center gap-1.5">
                <Building2 className="size-4" /> {studios.join(", ")}
              </span>
            )}
            {directors.length > 0 && (
              <span className="flex items-center gap-1.5">
                <Clapperboard className="size-4" /> Directed by{" "}
                {directorPeople.length
                  ? directorPeople.map((d, i) => (
                      <span key={d.tmdbId}>
                        {i > 0 && " & "}
                        <Link href={`/talent/${d.tmdbId}`} className="underline-offset-2 hover:text-primary hover:underline">{d.name}</Link>
                      </span>
                    ))
                  : directors.join(" & ")}
              </span>
            )}
          </div>

          {movie.genres.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {movie.genres.map((g) => (
                <span key={g} className="rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-xs">
                  {g}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
