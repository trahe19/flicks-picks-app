import type { Metadata } from "next";
import Link from "next/link";
import { getTalentIndex, type TalentCard } from "@/services/talent-pages.service";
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
export default async function TalentIndexPage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const { role = "actor" } = await searchParams;
  const isDir = role === "director";
  const { actors, directors } = await getTalentIndex();
  const list = isDir ? directors : actors;
  const podium = list.slice(0, 3);
  const rest = list.slice(3);
  const MEDAL = ["#f5b942", "#c9d1d9", "#d08a4e"];

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-4 pb-16 pt-8 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-4xl font-semibold">Actors & Directors</h1>
          <p className="text-muted-foreground">Everyone who can score this season, ranked by fantasy points. Not out yet? Ranked by buzz.</p>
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
              href={`/talent?role=${key}`}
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

      {list.length === 0 ? (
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
