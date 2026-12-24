import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BrowseFilters } from "@/components/movie/BrowseFilters";
import { BROWSE_PAGE_SIZE, GENRES, SORTS, browseMovies, type BrowseSort } from "@/services/browse.service";
import { CATALOG_OLDEST_YEAR } from "@/services/catalog.service";

export const metadata: Metadata = { title: "Browse movies" };

type Props = { searchParams: Promise<{ year?: string; genre?: string; sort?: string; q?: string; page?: string; released?: string; soon?: string }> };

/** Every movie since 2015: filter by year and genre, sort, search. */
export default async function BrowseMoviesPage({ searchParams }: Props) {
  const sp = await searchParams;
  const thisYear = new Date().getUTCFullYear();
  const years = Array.from({ length: thisYear + 1 - CATALOG_OLDEST_YEAR + 1 }, (_, i) => thisYear + 1 - i);
  const year = Number(sp.year) || undefined;
  const sort = (sp.sort && sp.sort in SORTS ? sp.sort : "points") as BrowseSort;
  const page = Math.max(1, Number(sp.page) || 1);
  const { movies, total } = await browseMovies({ year, genre: sp.genre, sort, q: sp.q, page, released: sp.released === "1", soon: sp.soon === "1" });
  const title = sp.soon === "1" ? "Coming soon to theaters" : [year, sp.genre].filter(Boolean).join(" ") ? `${[year, sp.genre].filter(Boolean).join(" ")} movies` : "All movies";
  const pages = Math.max(1, Math.ceil(total / BROWSE_PAGE_SIZE));
  const href = (p: number) => {
    const next = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as Array<[string, string]>);
    next.set("page", String(p));
    return `/movies?${next}`;
  };

  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 pb-16 pt-8">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <Link href="/top" className="text-sm text-muted-foreground hover:text-foreground">
            ← Movies
          </Link>
          <h1 className="text-3xl font-black tracking-tight">{title}</h1>
        </div>
      </header>
      <Suspense>
        <BrowseFilters years={years} genres={GENRES} sorts={Object.entries(SORTS).map(([key, s]) => ({ key, label: s.label }))} />
      </Suspense>
      {movies.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">No movies match those filters.</p>
      ) : (
        <ul className="grid grid-cols-3 gap-x-2.5 gap-y-4 sm:grid-cols-4 md:grid-cols-6">
          {movies.map((m) => (
            <li key={m.id}>
              <Link href={`/movies/${m.id}`} className="group block">
                <div className="aspect-[2/3] overflow-hidden rounded-lg bg-white/5 ring-1 ring-white/10 transition group-hover:ring-2 group-hover:ring-primary">
                  {m.poster_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.poster_url} alt="" loading="lazy" className="size-full object-cover" />
                  )}
                </div>
                <p className="mt-1 line-clamp-2 text-xs font-semibold leading-tight group-hover:text-primary">{m.title}</p>
                {m.stat && <p className="text-[11px] font-semibold tabular-nums text-primary">{m.stat}</p>}
                <p className="text-[11px] text-muted-foreground">
                  {m.release_date?.slice(0, 4)}
                  {sp.genre && m.genres?.includes(sp.genre) ? ` · ${sp.genre}` : m.genres?.[0] ? ` · ${m.genres[0]}` : ""}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-sm" aria-label="Pages">
          {page > 1 ? (
            <Link href={href(page - 1)} className="rounded-full border px-3 py-1 hover:bg-accent">
              ← Previous
            </Link>
          ) : (
            <span className="rounded-full border px-3 py-1 opacity-40">← Previous</span>
          )}
          <span className="text-muted-foreground">
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <Link href={href(page + 1)} className="rounded-full border px-3 py-1 hover:bg-accent">
              Next →
            </Link>
          ) : (
            <span className="rounded-full border px-3 py-1 opacity-40">Next →</span>
          )}
        </nav>
      )}
    </main>
  );
}
