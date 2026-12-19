import Link from "next/link";
import type { Movie } from "@/types";

/** Letterboxd-style poster wall: just posters, details on hover. */
export function PosterGrid({ movies }: { movies: Movie[] }) {
  if (!movies.length) return null;
  return (
    <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7">
      {movies.map((m) => (
        <Link
          key={m.id}
          href={`/movies/${m.id}`}
          className="group relative aspect-[2/3] overflow-hidden rounded-lg bg-white/5 ring-1 ring-white/10 transition hover:ring-2 hover:ring-primary"
        >
          {m.poster_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={m.poster_url} alt={m.title} loading="lazy" className="size-full object-cover" />
          )}
          <div className="absolute inset-x-0 bottom-0 translate-y-2 bg-linear-to-t from-black/90 to-transparent p-2 pt-8 opacity-0 transition group-hover:translate-y-0 group-hover:opacity-100">
            <p className="line-clamp-2 text-xs font-semibold leading-tight">{m.title}</p>
            {m.release_date && (
              <p className="text-[10px] text-white/70">
                {new Date(`${m.release_date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
              </p>
            )}
          </div>
        </Link>
      ))}
    </div>
  );
}
