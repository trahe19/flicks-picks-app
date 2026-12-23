import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CalendarDays, Clapperboard } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureMovieFromTmdb } from "@/services/movie-import.service";
import { getMovieDetails, getTrailerForTmdb, tmdbPosterUrl, tmdbProfileUrl, usTheatricalDate } from "@/lib/tmdb/client";
import { MovieTrailer } from "@/components/movie/detail/MovieTrailer";
import { WhereToWatch } from "@/components/movie/detail/WhereToWatch";
import { cameosFor } from "@/content/cameos";
import { RatingBar } from "@/components/ratings/RatingBar";
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK_SUPPORTING_DATA } from "@/lib/flags";
import { RatingsStrip } from "@/components/movie/detail/RatingsStrip";
import { HallOfFameBadge, tierFrame, tierText } from "@/components/brand/HallOfFameBadge";
import { movieHof, allTimeEntry } from "@/utils/hall-of-fame";

export const revalidate = 86400;

/**
 * Any movie on TMDB, even ones not in a draft pool yet (far-off or limited releases),
 * so search and actor pages never dead-end. If we track the movie, go to its real page.
 */
async function load(tmdbId: string) {
  if (!/^\d{1,10}$/.test(tmdbId) || USE_MOCK_SUPPORTING_DATA || !process.env.TMDB_TOKEN) return null;
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const { data } = await createAdminClient().from("movies").select("id").eq("tmdb_id", Number(tmdbId)).maybeSingle();
    if (data) redirect(`/movies/${data.id}`);
  }
  let d: Awaited<ReturnType<typeof getMovieDetails>> | null = null;
  try {
    d = await getMovieDetails(Number(tmdbId));
  } catch {
    return null;
  }
  // English-language movies get the full page (stats, FlicksPoints, soundtrack, ratings): add it
  // to the catalog on first open. Anything else keeps this lighter page.
  if (d.original_language === "en" && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const id = await ensureMovieFromTmdb(d.id).catch(() => null);
    if (id) redirect(`/movies/${id}`);
  }
  return d;
}

export async function generateMetadata({ params }: { params: Promise<{ tmdbId: string }> }): Promise<Metadata> {
  const m = await load((await params).tmdbId);
  return { title: m?.title ?? "Movie", description: m?.overview?.slice(0, 160) };
}

export default async function FilmPage({ params }: { params: Promise<{ tmdbId: string }> }) {
  const m = await load((await params).tmdbId);
  if (!m) notFound();
  const date = usTheatricalDate(m) ?? m.release_date ?? null;
  const directors = (m.credits?.crew ?? []).filter((c) => c.job === "Director");
  const cast = [...(m.credits?.cast ?? [])].sort((a, b) => a.order - b.order).slice(0, 12);
  const studio = m.production_companies?.[0]?.name;
  const upcoming = !date || date > new Date().toISOString().slice(0, 10);
  const hof = movieHof(m.title, date ? Number(date.slice(0, 4)) : null);
  const supabase = await createClient();
  const [trailer, { data: { user } }] = await Promise.all([getTrailerForTmdb(m.id), supabase.auth.getUser()]);
  const cameos = cameosFor(m.title, date ? Number(date.slice(0, 4)) : null);
  const greats = allTimeEntry(m.title, date ? Number(date.slice(0, 4)) : null);

  return (
    <main className="pb-20">
      <section className="relative overflow-hidden border-b border-white/8">
        {m.backdrop_path && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={tmdbPosterUrl(m.backdrop_path, "original")} alt="" aria-hidden className="absolute inset-0 size-full object-cover opacity-30" />
        )}
        <div className="absolute inset-0 bg-linear-to-t from-background via-background/80 to-background/30" />
        <div className="relative mx-auto flex max-w-5xl flex-col gap-8 px-4 py-10 sm:flex-row sm:items-end sm:px-6 sm:py-14">
          <div className={`mx-auto aspect-[2/3] w-44 shrink-0 overflow-hidden rounded-2xl bg-white/5 shadow-2xl sm:mx-0 sm:w-52 ${hof ? tierFrame(hof.tier) : "ring-1 ring-white/10"}`}>
            {m.poster_path ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={tmdbPosterUrl(m.poster_path, "w500")} alt={m.title} className="size-full object-cover" />
            ) : (
              <div className="flex size-full items-center justify-center p-3 text-center text-sm text-muted-foreground">{m.title}</div>
            )}
          </div>
          <div className="min-w-0 flex-1 text-center sm:text-left">
            {hof && <HallOfFameBadge entry={hof} className="mb-2" />}
            {studio && <p className="text-sm text-primary">{studio}</p>}
            <h1 className={`mt-1 text-5xl font-semibold leading-tight ${tierText(hof?.tier)}`}>{m.title}</h1>
            <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm text-muted-foreground sm:justify-start">
              <span className="flex items-center gap-1.5">
                <CalendarDays className="size-4" />
                {date ? new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "Release date TBA"}
              </span>
              {directors.length > 0 && (
                <span className="flex items-center gap-1.5">
                  <Clapperboard className="size-4" /> Directed by{" "}
                  {directors.map((d, i) => (
                    <span key={d.id}>
                      {i > 0 && " & "}
                      <Link href={`/talent/${d.id}`} className="hover:text-primary hover:underline">{d.name}</Link>
                    </span>
                  ))}
                </span>
              )}
            </div>
            {m.genres.length > 0 && <p className="mt-2 text-sm text-muted-foreground">{m.genres.map((g) => g.name).join(" · ")}</p>}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-5xl space-y-10 px-4 pt-10 sm:px-6">
        {upcoming && (
          <p className="rounded-xl bg-card p-4 text-sm text-muted-foreground ring-1 ring-white/8">
            Not in a FlicksPicks draft pool yet. It joins automatically once its US theatrical date lands inside a season.
          </p>
        )}
        {!upcoming && (
          <RatingsStrip
            rt={greats?.movie.rt ?? null}
            meta={null}
            imdb={greats?.movie.imdb ?? null}
            site={null}
            tmdbId={m.id}
            imdbId={m.imdb_id}
            tmdbScore={!greats && m.vote_count && m.vote_count > 20 ? (m.vote_average ?? null) : null}
          />
        )}
        {greats && (
          <section className="rounded-2xl bg-card p-5 ring-1 ring-white/8">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-xl font-bold">
                #{greats.rank} on <Link href="/greats" className="text-amber-300 hover:underline">The FlicksPicks 100</Link>
              </h2>
              <p className="font-[family-name:var(--font-display)] text-3xl font-semibold">{Math.round(greats.movie.score.total)} pts</p>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              {[
                ["Box office", `$${greats.movie.adj.toLocaleString()}M today`, greats.movie.score.boxOffice],
                ["Critics", `${greats.movie.rt}% RT`, greats.movie.score.critics],
                ["Audience", `${greats.movie.imdb} IMDb`, greats.movie.score.audience],
                ["Oscars", `${greats.movie.wins} win${greats.movie.wins === 1 ? "" : "s"}${greats.movie.bp ? " · Best Picture" : ""}`, greats.movie.score.awards],
              ].map(([label, detail, pts]) => (
                <div key={label as string}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="font-semibold">+{Math.round(pts as number)}</dd>
                  <dd className="text-xs text-muted-foreground">{detail}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
        {!upcoming && (
          <RatingBar tmdbId={m.id} initial={null} distribution={Array(10).fill(0)} site={null} signedIn={!!user} canRate />
        )}
        <MovieTrailer url={trailer} title={m.title} />
        {!upcoming && <WhereToWatch tmdbId={m.id} title={m.title} />}
        {m.overview && (
          <section className="space-y-2">
            <h2 className="text-xl font-bold">Summary</h2>
            <p className="max-w-3xl leading-relaxed text-muted-foreground">{m.overview}</p>
          </section>
        )}
        {(cast.length > 0 || cameos.length > 0) && (
          <section className="space-y-4">
            <h2 className="text-xl font-bold">Cast</h2>
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
              {cast.map((c) => (
                <li key={c.id}>
                  <Link href={`/talent/${c.id}`} className="group flex items-center gap-3">
                    <div className="size-12 shrink-0 overflow-hidden rounded-full bg-white/5 ring-1 ring-white/10 group-hover:ring-primary">
                      {c.profile_path && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={tmdbProfileUrl(c.profile_path)} alt={c.name} className="size-full object-cover" />
                      )}
                    </div>
                    <span className="truncate text-sm font-medium group-hover:underline">{c.name}</span>
                  </Link>
                </li>
              ))}
              {cameos.map((c) => (
                <li key={c.name}>
                  <Link href={c.href} className="group flex items-center gap-3">
                    <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-black text-primary-foreground">
                      {c.name.split(" ").map((w) => w[0]).join("")}
                    </div>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium group-hover:underline">{c.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{c.character} · <span className="text-primary">{c.tag}</span></span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
