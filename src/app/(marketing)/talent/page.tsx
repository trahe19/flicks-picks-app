import type { Metadata } from "next";
import Link from "next/link";
import { getTalentIndex, TOP_ACTORS, TOP_DIRECTORS } from "@/services/talent-pages.service";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Actors & Directors" };
export const revalidate = 3600;

export default async function TalentIndexPage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const { role = "actor" } = await searchParams;
  const isDir = role === "director";
  const { actors, directors } = await getTalentIndex();
  const list = isDir ? directors : actors;

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-4 pb-16 pt-8 sm:px-6">
      <header className="space-y-1">
        <h1 className="text-4xl font-semibold">Actors & Directors</h1>
        <p className="text-muted-foreground">
          The top {TOP_ACTORS} actors and {TOP_DIRECTORS} directors you can draft. Tap anyone for their fantasy points and
          upcoming movies.
        </p>
      </header>
      <nav className="flex gap-2">
        {[
          { key: "actor", label: `Actors (${actors.length})` },
          { key: "director", label: `Directors (${directors.length})` },
        ].map((t) => (
          <Link
            key={t.key}
            href={`/talent?role=${t.key}`}
            className={cn(
              "rounded-full border px-4 py-1.5 text-sm font-medium",
              (t.key === "director") === isDir ? "border-primary bg-primary/15" : "border-white/10 text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {list.length === 0 ? (
        <p className="text-sm text-muted-foreground">Cast and crew load as the season&apos;s catalog syncs. Check back soon.</p>
      ) : (
        <ol className="grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
          {list.map((p) => (
            <li key={p.id}>
              <Link href={`/talent/${p.id}`} className="group block text-center">
                <div className="relative mx-auto aspect-square w-full overflow-hidden rounded-full bg-white/5 ring-1 ring-white/10 transition group-hover:ring-2 group-hover:ring-primary">
                  {p.profile_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.profile_url} alt={p.name} loading="lazy" className="size-full object-cover" />
                  )}
                </div>
                <p className="mt-2 line-clamp-1 text-sm font-medium group-hover:underline">{p.name}</p>
                <p className="text-xs text-muted-foreground">
                  #{p.rank} · {p.seasonMovies} this season
                </p>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
