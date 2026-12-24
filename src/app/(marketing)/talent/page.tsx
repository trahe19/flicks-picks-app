import type { Metadata } from "next";
import Link from "next/link";
import { getTalentIndex, type TalentCard } from "@/services/talent-pages.service";
import { getTalentStats, MIN_MOVIES, TALENT_SORTS, type TalentSort, type TalentStatRow } from "@/services/talent-stats.service";
import { Clapperboard, Drama } from "lucide-react";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Actors & Directors" };
export const revalidate = 3600;

function Face({ p, className }: { p: TalentCard; className?: string }) {
  return (
    <div className={cn("relative overflow-hidden rounded-full bg-white/5 ring-1 ring-white/10", className)}>
      {p.profile_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.profile_url} alt={p.name} loading="lazy" className="size-full object-cover" />
      ) : (
        <span className="flex size-full items-center justify-center text-sm font-semibold text-muted-foreground">
          {p.name.split(" ").map((n) => n[0]).join("").slice(0, 2)}
        </span>
      )}
    </div>
  );
}

// Film-strip sprocket holes along the top and bottom of each headshot.
const SPROCKETS = { backgroundImage: "radial-gradient(circle, rgba(255,255,255,0.28) 1.5px, transparent 2px)", backgroundSize: "10px 6px", backgroundRepeat: "repeat-x", backgroundPosition: "center" } as const;

const stat = (p: TalentCard) => (p.points ? `${p.points.toFixed(1)} pts` : `${p.seasonMovies} movie${p.seasonMovies === 1 ? "" : "s"} coming`);

/** Everyone you can draft, ranked by fantasy points this season: a podium, then the field. */
const money = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : `$${Math.round(n / 1e6)}M`);
const STAT_VALUE: Record<TalentSort, (r: TalentStatRow) => string> = {
  imdb: (r) => (r.imdb !== null ? r.imdb.toFixed(1) : "–"),
  rt: (r) => (r.rt !== null ? `${r.rt}%` : "–"),
  meta: (r) => (r.meta !== null ? String(r.meta) : "–"),
  boxoffice: (r) => money(r.boxoffice),
  avgbox: (r) => (r.avgbox !== null ? money(r.avgbox) : "–"),
  points: (r) => (r.points !== null ? r.points.toFixed(1) : "–"),
  movies: (r) => String(r.movies),
};

export default async function TalentIndexPage({ searchParams }: { searchParams: Promise<{ role?: string; view?: string; sort?: string }> }) {
  const { role = "actor", view, sort: rawSort } = await searchParams;
  const isDir = role === "director";
  const stats = view === "stats";
  const sort: TalentSort = TALENT_SORTS.some((s) => s.key === rawSort) ? (rawSort as TalentSort) : "imdb";
  const qs = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams({ role, ...(stats ? { view: "stats", sort } : {}) });
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) p.delete(k);
      else p.set(k, v);
    }
    return `/talent?${p.toString()}`;
  };
  const statRows = stats ? await getTalentStats(isDir ? "director" : "actor", sort) : [];
  const { actors, directors } = stats ? { actors: [], directors: [] } : await getTalentIndex();
  const list = isDir ? directors : actors;
  const podium = list.slice(0, 3);
  const rest = list.slice(3);
  const MEDAL = ["#f5b942", "#c9d1d9", "#d08a4e"];

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-4 pb-16 pt-8 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-4xl font-semibold">Actors & Directors</h1>
          <p className="text-muted-foreground">
            {stats
              ? `Whole careers, across every movie we have stats for. Score averages need ${MIN_MOVIES}+ movies; box office is US, in today's dollars.`
              : "Everyone who can score this season, ranked by FlicksPoints. Not out yet? Ranked by buzz."}
          </p>
        </div>
        <div className="flex rounded-full border p-1 text-sm font-medium">
          <Link href={qs({ view: null, sort: null })} className={cn("rounded-full px-4 py-1.5", !stats ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>This season</Link>
          <Link href={qs({ view: "stats", sort })} className={cn("rounded-full px-4 py-1.5", stats ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>Career stats</Link>
        </div>
      </header>

      {/* Marquee-style switch */}
      <nav className="grid grid-cols-2 gap-3">
        {[
          { key: "actor", label: "Actors", icon: Drama },
          { key: "director", label: "Directors", icon: Clapperboard },
        ].map(({ key, label, icon: Icon }) => {
          const on = (key === "director") === isDir;
          return (
            <Link
              key={key}
              href={qs({ role: key })}
              aria-current={on ? "page" : undefined}
              className={cn(
                "group relative flex items-center justify-center gap-3 rounded-2xl border-2 border-dotted px-4 py-5 font-[family-name:var(--font-display)] text-2xl font-semibold transition sm:text-3xl",
                on
                  ? "border-amber-300 bg-linear-to-b from-amber-400/25 to-amber-600/10 text-amber-100 shadow-[0_0_30px_rgba(245,185,66,0.25)]"
                  : "border-white/15 bg-card text-muted-foreground hover:border-amber-300/60 hover:text-foreground",
              )}
            >
              <Icon className={cn("size-7 transition group-hover:scale-110", on ? "text-amber-300" : "")} />
              {label}
            </Link>
          );
        })}
      </nav>

      {stats ? (
        <section className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {TALENT_SORTS.map((s) => (
              <Link key={s.key} href={qs({ sort: s.key })} className={cn("rounded-full border px-3 py-1 text-xs font-semibold", sort === s.key ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary/60")}>
                {s.label}
              </Link>
            ))}
          </div>
          {statRows.length === 0 ? (
            <p className="text-sm text-muted-foreground">Not enough movie stats loaded yet. More fill in every night.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left">#</th>
                    <th className="px-3 py-2 text-left">{isDir ? "Director" : "Actor"}</th>
                    {TALENT_SORTS.map((s) => (
                      <th key={s.key} className={cn("px-3 py-2 text-right font-medium", sort === s.key && "text-primary")}>
                        <Link href={qs({ sort: s.key })} className="hover:underline">{s.label.replace("Avg ", "").replace("Rotten Tomatoes", "RT").replace("Box office per movie", "Per movie").replace("Total box office", "Box office").replace("Most movies", "Movies")}</Link>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {statRows.map((r, i) => (
                    <tr key={r.id} className="border-t border-white/5 hover:bg-white/[0.03]">
                      <td className="px-3 py-2 tabular-nums text-muted-foreground">{i + 1}</td>
                      <td className="px-3 py-2">
                        <Link href={`/talent/${r.id}`} className="flex items-center gap-2 hover:underline">
                          <span className="size-8 shrink-0 overflow-hidden rounded-full bg-white/5">
                            {r.profile_url && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={r.profile_url} alt="" loading="lazy" className="size-full object-cover" />
                            )}
                          </span>
                          <span className="truncate font-medium">{r.name}</span>
                        </Link>
                      </td>
                      {TALENT_SORTS.map((s) => (
                        <td key={s.key} className={cn("px-3 py-2 text-right tabular-nums", sort === s.key ? "font-bold text-primary" : "text-muted-foreground")}>{STAT_VALUE[s.key](r)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : list.length === 0 ? (
        <p className="text-sm text-muted-foreground">Cast and crew load as the season&apos;s catalog syncs. Check back soon.</p>
      ) : (
        <>
          {/* Podium */}
          <ol className="grid grid-cols-3 items-end gap-3 sm:gap-6">
            {[podium[1], podium[0], podium[2]].map((p, slot) => {
              if (!p) return <li key={`empty-${slot}`} />;
              const i = p.rank - 1;
              return (
                <li key={p.id} className={cn(i === 0 ? "sm:-translate-y-4" : "")}>
                  <Link
                    href={`/talent/${p.id}`}
                    className="group flex flex-col items-center rounded-2xl bg-card p-4 text-center ring-1 ring-white/8 transition hover:ring-primary/60"
                    style={{ boxShadow: `0 0 28px ${MEDAL[i]}22` }}
                  >
                    <div className="relative">
                      <Face p={p} className={cn("ring-2", i === 0 ? "size-24 sm:size-32" : "size-20 sm:size-24")} />
                      <span
                        className="absolute -bottom-1 left-1/2 flex size-7 -translate-x-1/2 items-center justify-center rounded-full text-sm font-black text-black"
                        style={{ background: MEDAL[i] }}
                      >
                        {i + 1}
                      </span>
                    </div>
                    <p className="mt-3 line-clamp-1 font-semibold group-hover:underline">{p.name}</p>
                    <p className="text-sm font-bold tabular-nums" style={{ color: MEDAL[i] }}>{stat(p)}</p>
                  </Link>
                </li>
              );
            })}
          </ol>

          {/* The field: film-frame headshots */}
          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {rest.map((p) => (
              <li key={p.id}>
                <Link href={`/talent/${p.id}`} className="group block rounded-xl bg-neutral-950 p-1.5 ring-1 ring-white/10 transition hover:-translate-y-0.5 hover:ring-amber-300/70">
                  <div aria-hidden className="mb-1 h-1.5" style={SPROCKETS} />
                  <div className="relative aspect-[3/4] overflow-hidden rounded-md bg-white/5">
                    {p.profile_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.profile_url} alt={p.name} loading="lazy" className="size-full object-cover transition duration-300 group-hover:scale-105" />
                    ) : (
                      <span className="flex size-full items-center justify-center text-lg font-semibold text-muted-foreground">{p.name.split(" ").map((n) => n[0]).join("").slice(0, 2)}</span>
                    )}
                    <span className="absolute left-1.5 top-1.5 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-300">#{p.rank}</span>
                    <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/90 to-transparent px-2 pb-1.5 pt-6">
                      <span className="block truncate text-sm font-semibold text-white">{p.name}</span>
                      <span className={cn("block text-xs font-medium tabular-nums", p.points ? (p.points > 0 ? "text-amber-300" : "text-rose-400") : "text-white/60")}>{stat(p)}</span>
                    </span>
                  </div>
                  <div aria-hidden className="mt-1 h-1.5" style={SPROCKETS} />
                </Link>
              </li>
            ))}
          </ol>
        </>
      )}
    </main>
  );
}
