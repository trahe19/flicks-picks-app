import Link from "next/link";
import type { Movie } from "@/types";

function monthDay(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(`${iso}T12:00:00`);
  const thisYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-US", thisYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
}

/** Horizontal, swipeable row of posters. Posters do the talking. */
export function PosterRail({ movies, title, subtitle }: { movies: Movie[]; title: string; subtitle?: string }) {
  if (!movies.length) return null;
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-bold">{title}</h2>
        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6">
        {movies.map((m) => (
          <Link key={m.id} href={`/movies/${m.id}`} className="group w-32 shrink-0 snap-start sm:w-36">
            <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-white/5 ring-1 ring-white/10 transition group-hover:-translate-y-1 group-hover:ring-primary/60">
              {m.poster_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={m.poster_url} alt={m.title} loading="lazy" className="size-full object-cover" />
              )}
              <span className="absolute left-1.5 top-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold backdrop-blur">
                {monthDay(m.release_date)}
              </span>
            </div>
            <p className="mt-1.5 line-clamp-2 text-xs font-semibold leading-tight">{m.title}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
