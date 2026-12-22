import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { PosterGrid } from "@/components/movie/PosterGrid";
import { getUpcomingPosterMovies } from "@/services/movie.service";
import { GENRES, genreCovers, getTopScorers, scoredYears } from "@/services/browse.service";
import { getTalentIndex } from "@/services/talent-pages.service";
import { RankYearSelect } from "@/components/movie/RankYearSelect";
import { YearJump } from "@/components/movie/YearJump";
import { CATALOG_OLDEST_YEAR } from "@/services/catalog.service";
import { Crown } from "lucide-react";

export const metadata: Metadata = { title: "Movies" };
export const revalidate = 300;

const RANKS = [
  { key: "movie", label: "Movies" },
  { key: "actor", label: "Actors" },
  { key: "director", label: "Directors" },
] as const;

export default async function TopPage({ searchParams }: { searchParams: Promise<{ rank?: string; year?: string }> }) {
  const sp = await searchParams;
  const rank = RANKS.find((t) => t.key === sp.rank)?.key ?? "movie";
  const [upcoming, covers, years] = await Promise.all([
    getUpcomingPosterMovies(14).catch(() => []),
    genreCovers().catch(() => ({}) as Record<string, string | null>),
    scoredYears().catch(() => [] as number[]),
  ]);
  const year = years.includes(Number(sp.year)) ? Number(sp.year) : (years[0] ?? new Date().getUTCFullYear());
  const [scorers, talent] = await Promise.all([
    rank === "movie" ? getTopScorers(year, 25) : Promise.resolve([]),
    rank === "movie" ? Promise.resolve({ actors: [], directors: [] }) : getTalentIndex(year),
  ]);
  const people = (rank === "actor" ? talent.actors : talent.directors).filter((p) => p.points !== 0).slice(0, 25);
  const thisYear = new Date().getUTCFullYear();
  const allYears = Array.from({ length: thisYear + 1 - CATALOG_OLDEST_YEAR + 1 }, (_, i) => thisYear + 1 - i);

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 pb-16 pt-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-4xl font-semibold">Movies</h1>
          <p className="mt-1 text-muted-foreground">Scout this season&apos;s releases, browse every movie ever made, and rate what you&apos;ve seen.</p>
        </div>

      </header>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-xl font-bold">Coming soon to theaters</h2>
          <Link href="/movies?soon=1" className="text-sm font-medium text-primary hover:underline">
            See all
          </Link>
        </div>
        <PosterGrid movies={upcoming} />
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-bold">Browse by genre</h2>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {GENRES.map((g) => (
            <li key={g}>
              <Link href={`/movies?genre=${encodeURIComponent(g)}`} className="group relative flex h-20 items-end overflow-hidden rounded-xl bg-card p-2.5 ring-1 ring-white/8 transition hover:ring-primary">
                {covers[g] && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={covers[g]!} alt="" loading="lazy" className="absolute inset-0 size-full object-cover opacity-50 transition group-hover:opacity-70" />
                )}
                <span className="absolute inset-0 bg-linear-to-t from-black/80 to-transparent" />
                <span className="relative text-sm font-bold">{g}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-bold">Browse by year</h2>
        <YearJump years={allYears} />
      </section>

      <Link
        href="/greats"
        className="group relative flex items-center gap-5 overflow-hidden rounded-2xl p-6 ring-1 ring-slate-200/30 transition hover:-translate-y-0.5 hover:ring-slate-100/70 sm:p-8"
        style={{ background: "radial-gradient(120% 140% at 0% 0%, rgba(226,232,240,0.22), transparent 55%), linear-gradient(135deg, #1b1d24, #0c0d11 60%, #2a2416)" }}
      >
        <span aria-hidden className="pointer-events-none absolute -right-6 -top-10 font-[family-name:var(--font-display)] text-[9rem] font-semibold leading-none text-white/5">100</span>
        <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-slate-100 to-slate-400 text-slate-900 shadow-[0_0_40px_rgba(226,232,240,0.35)] transition group-hover:scale-105">
          <Crown className="size-8" />
        </span>
        <span className="relative min-w-0">
          <span className="block text-xs font-semibold uppercase tracking-[0.3em] text-slate-300">All-Time Greats</span>
          <span className="block font-[family-name:var(--font-display)] text-3xl font-semibold leading-tight text-white sm:text-4xl">The FlicksPicks 100</span>
          <span className="block text-sm text-slate-300/80">The greatest movies, directors and stars ever, scored the FlicksPicks way.</span>
        </span>
      </Link>

      {/* Rankings: FlicksPicks points by default; player ratings stay separate. */}
      <section id="rankings" className="scroll-mt-24 space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Rankings</h2>
            <p className="text-sm text-muted-foreground">
              The top {rank === "movie" ? "movies" : rank === "actor" ? "actors" : "directors"} of {year} by FlicksPicks points, scored exactly like the game.
            </p>
          </div>
          {years.length > 0 && <RankYearSelect years={years} year={year} rank={rank} />}
        </div>
        <nav className="flex gap-1 overflow-x-auto border-b">
          {RANKS.map((t) => (
            <Link
              key={t.key}
              href={`/top?rank=${t.key}&year=${year}#rankings`}
              scroll={false}
              className={cn("-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-medium", rank === t.key ? "border-primary" : "border-transparent text-muted-foreground hover:text-foreground")}
            >
              {t.label}
            </Link>
          ))}
        </nav>

        {rank === "movie" ? (
          scorers.length === 0 ? (
            <p className="text-sm text-muted-foreground">No scores for {year} yet.</p>
          ) : (
            <ol className="space-y-2">
              {scorers.map((m, i) => (
                <li key={m.id} className="flex items-center gap-3 rounded-lg bg-muted/30 p-2">
                  <span className="w-7 text-right text-sm font-semibold tabular-nums text-muted-foreground">{i + 1}</span>
                  {m.poster_url ? (
                    <Image src={m.poster_url} alt="" width={40} height={60} className="h-15 w-10 shrink-0 rounded object-cover" unoptimized />
                  ) : (
                    <span className="h-15 w-10 shrink-0 rounded bg-muted" />
                  )}
                  <div className="min-w-0 flex-1">
                    <Link href={`/movies/${m.id}`} className="block truncate text-sm font-medium hover:underline">{m.title}</Link>
                    <p className="text-xs text-muted-foreground">{m.release_date ? new Date(`${m.release_date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : ""}</p>
                  </div>
                  <span className={cn("text-lg font-bold tabular-nums", m.fantasy_points >= 0 ? "text-primary" : "text-rose-400")}>{m.fantasy_points.toFixed(1)}</span>
                </li>
              ))}
            </ol>
          )
        ) : (
          <>
            <ol className="grid gap-2 sm:grid-cols-2">
              {people.length === 0 && <li className="text-sm text-muted-foreground">No scores for {year} yet.</li>}
              {people.map((p, i) => (
                <li key={p.id}>
                  <Link href={`/talent/${p.id}`} className="flex items-center gap-3 rounded-lg bg-muted/30 p-2 hover:bg-muted/50">
                    <span className="w-7 text-right text-sm font-semibold tabular-nums text-muted-foreground">{i + 1}</span>
                    <span className="size-10 shrink-0 overflow-hidden rounded-full bg-muted">
                      {p.profile_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.profile_url} alt="" loading="lazy" className="size-full object-cover" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.name}</span>
                    <span className="text-sm font-bold tabular-nums text-primary">{p.points ? p.points.toFixed(1) : "–"}</span>
                  </Link>
                </li>
              ))}
            </ol>
            <Link href={`/talent?role=${rank}`} className="inline-block text-sm font-medium text-primary hover:underline">This season&apos;s full {rank === "actor" ? "actor" : "director"} board →</Link>
          </>
        )}
      </section>
    </main>
  );
}
