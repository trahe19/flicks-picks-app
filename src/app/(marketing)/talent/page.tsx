import type { Metadata } from "next";
import Link from "next/link";
import { getTalentIndex, type TalentCard } from "@/services/talent-pages.service";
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
        <nav className="flex rounded-full border border-white/10 p-1">
          {[
            { key: "actor", label: "Actors" },
            { key: "director", label: "Directors" },
          ].map((t) => (
            <Link
              key={t.key}
              href={`/talent?role=${t.key}`}
              aria-current={(t.key === "director") === isDir ? "page" : undefined}
              className={cn(
                "rounded-full px-4 py-1.5 text-sm font-medium transition",
                (t.key === "director") === isDir ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      </header>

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

          {/* The field */}
          <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {rest.map((p) => (
              <li key={p.id}>
                <Link href={`/talent/${p.id}`} className="group flex items-center gap-3 rounded-xl bg-card/60 p-2.5 ring-1 ring-white/6 transition hover:bg-card hover:ring-primary/50">
                  <span className="w-8 text-right text-sm font-semibold tabular-nums text-muted-foreground">{p.rank}</span>
                  <Face p={p} className="size-11 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium group-hover:underline">{p.name}</span>
                    <span className={cn("block text-xs tabular-nums", p.points ? (p.points > 0 ? "text-primary" : "text-rose-400") : "text-muted-foreground")}>{stat(p)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </>
      )}
    </main>
  );
}
