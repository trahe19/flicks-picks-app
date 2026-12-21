import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { getTopRated } from "@/services/ratings.service";
import { formatScore, scoreTone } from "@/utils/rating";
import { cn } from "@/lib/utils";
import { Swords, UserRound, Sprout, TrendingUp } from "lucide-react";
import { PosterGrid } from "@/components/movie/PosterGrid";
import { getUpcomingPosterMovies } from "@/services/movie.service";
import { GENRES, genreCovers } from "@/services/browse.service";
import { CATALOG_OLDEST_YEAR } from "@/services/catalog.service";

export const metadata: Metadata = { title: "Movies" };
export const revalidate = 300;

const TABS = [
  { key: "movie", label: "Movies" },
  { key: "actor", label: "Actor performances" },
  { key: "director", label: "Directors" },
] as const;

export default async function TopPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab = "movie" } = await searchParams;
  const kind = TABS.find((t) => t.key === tab)?.key ?? "movie";
  const [strict, upcoming, covers] = await Promise.all([getTopRated(kind, 2, 100), getUpcomingPosterMovies(14).catch(() => []), genreCovers().catch(() => ({}) as Record<string, string | null>)]);
  const thisYear = new Date().getUTCFullYear();
  const years = Array.from({ length: thisYear + 1 - CATALOG_OLDEST_YEAR + 1 }, (_, i) => thisYear + 1 - i);
  // Early on, few movies have two ratings: show single ratings too until the board fills up.
  const early = strict.length < 5;
  const rows = early ? await getTopRated(kind, 1, 100) : strict;

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 pb-16 pt-8">
      <header>
        <h1 className="text-4xl font-semibold">Movies</h1>
        <p className="mt-1 text-muted-foreground">Scout this season&apos;s releases, browse every movie since 2015, and rate what you&apos;ve seen.</p>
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
        <div className="flex flex-wrap gap-2">
          {years.map((y) => (
            <Link key={y} href={`/movies?year=${y}`} className="rounded-full border px-4 py-1.5 text-sm font-semibold tabular-nums hover:border-primary hover:text-primary">
              {y}
            </Link>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-bold">Fantasy tools</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Link href="/projections" className="group flex items-start gap-3 rounded-2xl bg-card p-5 ring-1 ring-white/8 transition hover:ring-primary/50">
            <TrendingUp className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <p className="font-semibold group-hover:underline">Projections</p>
              <p className="text-sm text-muted-foreground">Projected points for upcoming releases, plus start-or-sit.</p>
            </div>
          </Link>
          <Link href="/talent" className="group flex items-start gap-3 rounded-2xl bg-card p-5 ring-1 ring-white/8 transition hover:ring-primary/50">
            <UserRound className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <p className="font-semibold group-hover:underline">Actors & Directors</p>
              <p className="text-sm text-muted-foreground">Fantasy points and upcoming movies for the top talent.</p>
            </div>
          </Link>
          <Link href="/mock-draft" className="group flex items-start gap-3 rounded-2xl bg-card p-5 ring-1 ring-white/8 transition hover:ring-primary/50">
            <Swords className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <p className="font-semibold group-hover:underline">Mock draft</p>
              <p className="text-sm text-muted-foreground">Practice your draft against bots and get graded.</p>
            </div>
          </Link>
          <Link href="/indie" className="group flex items-start gap-3 rounded-2xl bg-emerald-500/10 p-5 ring-1 ring-emerald-400/30 transition hover:ring-emerald-400/70">
            <Sprout className="mt-0.5 size-5 shrink-0 text-emerald-300" />
            <div>
              <p className="font-semibold group-hover:underline">Indie Spotlight</p>
              <p className="text-sm text-muted-foreground">Small movies and breakout hits. Cheap hits are fantasy gold.</p>
            </div>
          </Link>
        </div>
      </section>

      <header>
        <h2 className="text-xl font-bold">Top rated by players</h2>
        <p className="text-sm text-muted-foreground">
          FlicksPicks scores: everyone&apos;s ratings averaged on a 1.0–10.0 scale. {early ? "Early days: every rated movie shows until more ratings come in." : "Two or more ratings to qualify."}
        </p>
      </header>
      <nav className="flex gap-1 border-b">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/top?tab=${t.key}`}
            className={cn("-mb-px border-b-2 px-3 py-2 text-sm font-medium", kind === t.key ? "border-primary" : "border-transparent text-muted-foreground hover:text-foreground")}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No qualifying ratings yet. Rate a few movies to get the board started.</p>
      ) : (
        <ol className="space-y-2">
          {rows.map((r, i) => (
            <li key={r.id} className="flex items-center gap-3 rounded-lg bg-muted/30 p-2">
              <span className="w-7 text-right text-sm font-semibold tabular-nums text-muted-foreground">{i + 1}</span>
              {r.image ? (
                <Image src={r.image} alt="" width={40} height={60} className={cn("shrink-0 object-cover", kind === "movie" ? "h-15 w-10 rounded" : "size-10 rounded-full")} unoptimized />
              ) : (
                <span className="size-10 shrink-0 rounded bg-muted" />
              )}
              <div className="min-w-0 flex-1">
                {r.movieId ? (
                  <Link href={`/movies/${r.movieId}`} className="block truncate text-sm font-medium hover:underline">{r.name}</Link>
                ) : (
                  <p className="truncate text-sm font-medium">{r.name}</p>
                )}
                <p className="text-xs text-muted-foreground">{r.sub} · {r.count} rating{r.count === 1 ? "" : "s"}</p>
              </div>
              <span className={cn("text-lg font-bold tabular-nums", scoreTone(r.avg))}>{formatScore(r.avg)}</span>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
