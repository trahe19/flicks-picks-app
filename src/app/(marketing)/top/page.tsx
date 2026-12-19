import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { getTopRated } from "@/services/ratings.service";
import { formatScore, scoreTone } from "@/utils/rating";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Top rated" };
export const revalidate = 300;

const TABS = [
  { key: "movie", label: "Movies" },
  { key: "actor", label: "Actor performances" },
  { key: "director", label: "Directors" },
] as const;

export default async function TopPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab = "movie" } = await searchParams;
  const kind = TABS.find((t) => t.key === tab)?.key ?? "movie";
  const rows = await getTopRated(kind, 2, 100);

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 pb-16 pt-8">
      <header>
        <h1 className="text-2xl font-bold">Top rated</h1>
        <p className="text-sm text-muted-foreground">
          FlicksPicks scores: everyone&apos;s ratings averaged on a 1.0–10.0 scale. Two or more ratings to qualify.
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
