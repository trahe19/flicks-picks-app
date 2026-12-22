import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { browseMovies, getTopScorers, scoredYears } from "@/services/browse.service";
import { getTalentIndex } from "@/services/talent-pages.service";
import { RankYearSelect } from "@/components/movie/RankYearSelect";
import { Crown, Film } from "lucide-react";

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
  const [soonPage, years] = await Promise.all([
    browseMovies({ soon: true, sort: "points", page: 1 }).catch(() => ({ movies: [], total: 0 })),
    scoredYears().catch(() => [] as number[]),
  ]);
  const soon = soonPage.movies.slice(0, 6);
  const topYear = years[0] ?? new Date().getUTCFullYear();
  const topSix = await getTopScorers(topYear, 6).catch(() => []);
  const year = years.includes(Number(sp.year)) ? Number(sp.year) : (years[0] ?? new Date().getUTCFullYear());
  const [scorers, talent] = await Promise.all([
    rank === "movie" ? getTopScorers(year, 25) : Promise.resolve([]),
    rank === "movie" ? Promise.resolve({ actors: [], directors: [] }) : getTalentIndex(year),
  ]);
  const people = (rank === "actor" ? talent.actors : talent.directors).filter((p) => p.points !== 0).slice(0, 25);

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 pb-16 pt-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-4xl font-semibold">Movies</h1>
          <p className="mt-1 text-muted-foreground">Scout this season&apos;s releases, browse every movie ever made, and rate what you&apos;ve seen.</p>
        </div>

      </header>

      {/* Browse everything, then the year's best */}
      <section className="space-y-4">
        <Link
          href="/movies"
          className="group flex items-center justify-between gap-4 rounded-2xl bg-primary px-6 py-5 text-primary-foreground shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl"
        >
          <span>
            <span className="block font-[family-name:var(--font-display)] text-2xl font-semibold">Browse all movies</span>
            <span className="block text-sm opacity-80">Every movie ever made, by year, genre and more</span>
          </span>
          <Film className="size-8 shrink-0 transition group-hover:scale-110" />
        </Link>
        {topSix.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <h2 className="text-xl font-bold">Top scorers of {topYear}</h2>
              <a href="#rankings" className="text-sm font-medium text-primary hover:underline">Full rankings</a>
            </div>
            <ol className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
              {topSix.map((m, i) => (
                <li key={m.id}>
                  <Link href={`/movies/${m.id}`} className="group relative block aspect-[2/3] overflow-hidden rounded-lg bg-white/5 ring-1 ring-white/10 transition hover:ring-2 hover:ring-primary">
                    {m.poster_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.poster_url} alt={m.title} loading="lazy" className="size-full object-cover" />
                    )}
                    <span className="absolute left-1.5 top-1.5 rounded bg-black/70 px-1.5 py-0.5 text-xs font-bold text-white">#{i + 1}</span>
                    <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/90 to-transparent px-2 pb-1.5 pt-6 text-right text-sm font-bold tabular-nums text-primary">
                      {m.fantasy_points.toFixed(1)}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <div className="flex items-baseline justify-between">
          <h2 className="text-xl font-bold">Coming soon to theaters</h2>
          <Link href="/movies?soon=1" className="text-sm font-medium text-primary hover:underline">Browse all</Link>
        </div>
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
          {soon.map((m) => (
            <Link key={m.id} href={`/movies/${m.id}`} className="group relative block aspect-[2/3] overflow-hidden rounded-lg bg-white/5 ring-1 ring-white/10 transition hover:ring-2 hover:ring-primary">
              {m.poster_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={m.poster_url} alt={m.title} loading="lazy" className="size-full object-cover" />
              )}
              {m.release_date && (
                <span className="absolute left-1.5 top-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                  {new Date(`${m.release_date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}
                </span>
              )}
            </Link>
          ))}
        </div>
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
