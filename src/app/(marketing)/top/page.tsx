import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { getTopRated } from "@/services/ratings.service";
import { formatScore, scoreTone } from "@/utils/rating";
import { cn } from "@/lib/utils";
import { PosterGrid } from "@/components/movie/PosterGrid";
import { getUpcomingPosterMovies } from "@/services/movie.service";
import { GENRES, genreCovers, getTopScorers, scoredYears } from "@/services/browse.service";
import { getTalentIndex } from "@/services/talent-pages.service";
import { RankYearSelect } from "@/components/movie/RankYearSelect";
import { YearJump } from "@/components/movie/YearJump";
import { CATALOG_OLDEST_YEAR } from "@/services/catalog.service";
import { Crown, Sprout, UserRound } from "lucide-react";

export const metadata: Metadata = { title: "Movies" };
export const revalidate = 300;

const RANKS = [
  { key: "movie", label: "Movies" },
  { key: "actor", label: "Actors" },
  { key: "director", label: "Directors" },
  { key: "ratings", label: "Player ratings" },
] as const;

export default async function TopPage({ searchParams }: { searchParams: Promise<{ rank?: string; year?: string }> }) {
  const sp = await searchParams;
  const rank = RANKS.find((t) => t.key === sp.rank)?.key ?? "movie";
  const [strict, upcoming, covers, years, talent] = await Promise.all([
    rank === "ratings" ? getTopRated("movie", 2, 100) : Promise.resolve([]),
    getUpcomingPosterMovies(14).catch(() => []),
    genreCovers().catch(() => ({}) as Record<string, string | null>),
    scoredYears().catch(() => [] as number[]),
    rank === "actor" || rank === "director" ? getTalentIndex() : Promise.resolve({ actors: [], directors: [] }),
  ]);
  const year = years.includes(Number(sp.year)) ? Number(sp.year) : (years[0] ?? new Date().getUTCFullYear());
  const scorers = rank === "movie" ? await getTopScorers(year, 25) : [];
  const people = rank === "actor" ? talent.actors : talent.directors;
  const thisYear = new Date().getUTCFullYear();
  const allYears = Array.from({ length: thisYear + 1 - CATALOG_OLDEST_YEAR + 1 }, (_, i) => thisYear + 1 - i);
  // Early on, few movies have two ratings: show single ratings too until the board fills up.
  const early = strict.length < 5;
  const rows = rank === "ratings" && early ? await getTopRated("movie", 1, 100) : strict;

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

      <section className="grid gap-3 sm:grid-cols-3">
        <Link href="/talent" className="group flex items-start gap-3 rounded-2xl bg-card p-5 ring-1 ring-white/8 transition hover:ring-primary/50">
          <UserRound className="mt-0.5 size-5 shrink-0 text-primary" />
          <div>
            <p className="font-semibold group-hover:underline">Actors & Directors</p>
            <p className="text-sm text-muted-foreground">This season&apos;s stars and filmmakers, their movies and how they&apos;re scoring.</p>
          </div>
        </Link>
        <Link href="/indie" className="group flex items-start gap-3 rounded-2xl bg-emerald-500/10 p-5 ring-1 ring-emerald-400/30 transition hover:ring-emerald-400/70">
          <Sprout className="mt-0.5 size-5 shrink-0 text-emerald-300" />
          <div>
            <p className="font-semibold group-hover:underline">Indie Spotlight</p>
            <p className="text-sm text-muted-foreground">Small movies, breakout hits and the new directors behind them.</p>
          </div>
        </Link>
        <Link href="/greats" className="group flex items-start gap-3 rounded-2xl bg-amber-500/10 p-5 ring-1 ring-amber-400/30 transition hover:ring-amber-400/70">
          <Crown className="mt-0.5 size-5 shrink-0 text-amber-300" />
          <div>
            <p className="font-semibold group-hover:underline">All-Time Greats</p>
            <p className="text-sm text-muted-foreground">The FlicksPicks 100: the best movies, directors and stars ever, ranked.</p>
          </div>
        </Link>
      </section>

      {/* Rankings: FlicksPicks points by default; player ratings stay separate. */}
      <section id="rankings" className="scroll-mt-24 space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Rankings</h2>
            <p className="text-sm text-muted-foreground">
              {rank === "ratings"
                ? `Player ratings: everyone's 1.0–10.0 scores averaged. ${early ? "Early days: every rated movie shows." : "Two or more ratings to qualify."}`
                : rank === "movie"
                  ? `The highest-scoring movies of ${year} by FlicksPicks points.`
                  : `This season's top ${rank === "actor" ? "actors" : "directors"} by FlicksPicks points.`}
            </p>
          </div>
          {rank === "movie" && years.length > 0 && <RankYearSelect years={years} year={year} />}
        </div>
        <nav className="flex gap-1 overflow-x-auto border-b">
          {RANKS.map((t) => (
            <Link
              key={t.key}
              href={`/top?rank=${t.key}#rankings`}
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
        ) : rank === "ratings" ? (
          rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No qualifying ratings yet. Rate a few movies to get the board started.</p>
          ) : (
            <ol className="space-y-2">
              {rows.map((r, i) => (
                <li key={r.id} className="flex items-center gap-3 rounded-lg bg-muted/30 p-2">
                  <span className="w-7 text-right text-sm font-semibold tabular-nums text-muted-foreground">{i + 1}</span>
                  {r.image ? (
                    <Image src={r.image} alt="" width={40} height={60} className="h-15 w-10 shrink-0 rounded object-cover" unoptimized />
                  ) : (
                    <span className="size-10 shrink-0 rounded bg-muted" />
                  )}
                  <div className="min-w-0 flex-1">
                    <Link href={`/movies/${r.movieId ?? r.id}`} className="block truncate text-sm font-medium hover:underline">{r.name}</Link>
                    <p className="text-xs text-muted-foreground">{r.sub} · {r.count} rating{r.count === 1 ? "" : "s"}</p>
                  </div>
                  <span className={cn("text-lg font-bold tabular-nums", scoreTone(r.avg))}>{formatScore(r.avg)}</span>
                </li>
              ))}
            </ol>
          )
        ) : (
          <>
            <ol className="grid gap-2 sm:grid-cols-2">
              {people.slice(0, 20).map((p) => (
                <li key={p.id}>
                  <Link href={`/talent/${p.id}`} className="flex items-center gap-3 rounded-lg bg-muted/30 p-2 hover:bg-muted/50">
                    <span className="w-7 text-right text-sm font-semibold tabular-nums text-muted-foreground">{p.rank}</span>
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
            <Link href={`/talent?role=${rank}`} className="inline-block text-sm font-medium text-primary hover:underline">See every {rank === "actor" ? "actor" : "director"} →</Link>
          </>
        )}
      </section>
    </main>
  );
}
