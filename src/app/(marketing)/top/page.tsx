import type { Metadata } from "next";
import Link from "next/link";
import { browseMovies } from "@/services/browse.service";
import { seasonOutlook, upcomingSeason } from "@/services/projected-talent.service";
import { Crown, Film, Users } from "lucide-react";
import { Suspense } from "react";
import { ForYou } from "@/components/movie/ForYou";
import { FilmOfTheDay } from "@/components/daily/FilmOfTheDay";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Movies" };

export default async function TopPage() {
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  const topYear = upcomingSeason();
  const [soonPage, outlook] = await Promise.all([
    browseMovies({ soon: true, sort: "points", page: 1 }).catch(() => ({ movies: [], total: 0 })),
    seasonOutlook(topYear, new Date().toISOString().slice(0, 10)).catch(() => ({ season: topYear, movies: [], actors: [], directors: [] })),
  ]);
  const soon = soonPage.movies.filter((m) => m.poster_url).slice(0, 6);
  // The season's most projected FlicksPoints, so nothing shows 0 before it starts.
  const topSix = outlook.movies.slice(0, 6);
  const people = [
    ...outlook.actors.slice(0, 4).map((p) => ({ ...p, id: p.person_id, label: "Actor" })),
    ...outlook.directors.slice(0, 2).map((p) => ({ ...p, id: p.person_id, label: "Director" })),
  ];

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 pb-16 pt-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="display-title text-4xl">Movies</h1>
          <p className="mt-1 text-muted-foreground">Scout this season&apos;s releases, browse every movie ever made, and rate what you&apos;ve seen.</p>
        </div>

      </header>

      <Suspense fallback={<div className="h-44 animate-pulse rounded-2xl bg-white/5" />}>
        <FilmOfTheDay userId={user?.id ?? null} />
      </Suspense>

      <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-white/5" />}>
        <ForYou />
      </Suspense>

      {/* Browse everything, then the year's best */}
      <section className="space-y-4">
        <Link
          href="/movies"
          className="ticket group flex items-center justify-between gap-4 rounded-2xl bg-primary px-8 py-5 text-primary-foreground shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl"
        >
          <span>
            <span className="block font-[family-name:var(--font-display)] text-2xl font-semibold">Browse all movies</span>
            <span className="block text-sm opacity-80">Every movie ever made, by year and genre, ranked by IMDb, Rotten Tomatoes, box office and more</span>
          </span>
          <Film className="size-8 shrink-0 transition group-hover:scale-110" />
        </Link>
        {topSix.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <h2 className="text-xl font-bold">Top projected movies of {topYear}</h2>
              <Link href={`/movies?year=${topYear}`} className="text-sm font-medium text-primary hover:underline">See all {topYear}</Link>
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
                      {m.points.toFixed(1)}
                      <span className="ml-1 text-[10px] font-semibold uppercase text-white/70">proj</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <Link
          href="/talent/browse"
          className="ticket group flex items-center justify-between gap-4 rounded-2xl bg-primary px-8 py-5 text-primary-foreground shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl"
        >
          <span>
            <span className="block font-[family-name:var(--font-display)] text-2xl font-semibold">Browse all actors &amp; directors</span>
            <span className="block text-sm opacity-80">Rank them by this season, IMDb, Rotten Tomatoes, box office and more</span>
          </span>
          <Users className="size-8 shrink-0 transition group-hover:scale-110" />
        </Link>
      {people.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xl font-bold">Top projected actors &amp; directors of {topYear}</h2>
            <Link href="/talent" className="text-sm font-medium text-primary hover:underline">See all</Link>
          </div>
          <ol className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
            {people.map((p) => (
              <li key={`${p.label}-${p.id}`}>
                <Link href={`/talent/${p.id}`} className="group block text-center">
                  <span className="relative mx-auto block aspect-square w-full max-w-28 overflow-hidden rounded-full bg-white/5 ring-1 ring-white/10 transition group-hover:ring-2 group-hover:ring-primary">
                    {p.profile_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.profile_url} alt={p.name} loading="lazy" className="size-full object-cover" />
                    )}
                  </span>
                  <span className="mt-2 block truncate text-sm font-semibold">{p.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {p.label} · <span className="font-semibold tabular-nums text-primary">{p.points.toFixed(1)}</span> proj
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
          <span className="eyebrow block text-slate-300">All-Time Greats</span>
          <span className="block font-[family-name:var(--font-display)] text-3xl font-semibold leading-tight text-white sm:text-4xl">The FlicksPicks 100</span>
          <span className="block text-sm text-slate-300/80">The greatest movies, directors and stars ever, scored the FlicksPicks way.</span>
        </span>
      </Link>

    </main>
  );
}
