import type { Metadata } from "next";
import Link from "next/link";
import { Users } from "lucide-react";
import { getTalentIndex } from "@/services/talent-pages.service";
import { careerRankedCount, getTalentStats } from "@/services/talent-stats.service";
import { scoredYears } from "@/services/browse.service";

export const metadata: Metadata = { title: "Actors & Directors" };
export const revalidate = 3600;

type Person = { id: string; name: string; profile_url: string | null; stat: string };

const READY = 30;
const money = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(1)}B` : `$${Math.round(n / 1e6)}M`);

function Row({ title, href, people }: { title: string; href: string; people: Person[] }) {
  if (people.length < 3) return null;
  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between">
        <h2 className="text-xl font-bold">{title}</h2>
        <Link href={href} className="text-sm font-medium text-primary hover:underline">
          See all
        </Link>
      </div>
      <ol className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
        {people.map((p, i) => (
          <li key={p.id}>
            <Link href={`/talent/${p.id}`} className="group block text-center">
              <span className="relative mx-auto block aspect-square w-full max-w-28 overflow-hidden rounded-full bg-white/5 ring-1 ring-white/10 transition group-hover:ring-2 group-hover:ring-primary">
                {p.profile_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.profile_url} alt={p.name} loading="lazy" className="size-full object-cover" />
                )}
              </span>
              <span className="mt-2 block truncate text-sm font-semibold group-hover:text-primary">
                <span className="text-muted-foreground tabular-nums">{i + 1}. </span>
                {p.name}
              </span>
              <span className="block text-xs font-semibold tabular-nums text-primary">{p.stat}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Actors & directors hub: browse everyone, this season's leaders, then career leaders. */
export default async function TalentHubPage() {
  const years = await scoredYears().catch(() => [] as number[]);
  const year = years[0] ?? new Date().getUTCFullYear();
  const [season, topDirectors, boxStars, criticsActors, boxDirectors, actorCount, directorCount] = await Promise.all([
    getTalentIndex(year),
    getTalentStats("director", "imdb", 6),
    getTalentStats("actor", "boxoffice", 6),
    getTalentStats("actor", "rt", 6),
    getTalentStats("director", "boxoffice", 6),
    careerRankedCount("actor"),
    careerRankedCount("director"),
  ]);
  // Career leaderboards show once enough careers are in to be meaningful (they load biggest names first).
  const actorsReady = actorCount >= READY;
  const directorsReady = directorCount >= READY;
  const pts = (p: { id: string; name: string; profile_url: string | null; points: number }): Person => ({ ...p, stat: `${p.points.toFixed(1)} pts` });

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 pb-16 pt-8">
      <header>
        <h1 className="text-4xl font-semibold">Actors &amp; Directors</h1>
        <p className="mt-1 text-muted-foreground">Who&apos;s scoring this season, and who&apos;s had the best careers.</p>
      </header>

      <Link
        href="/talent/browse"
        className="group flex items-center justify-between gap-4 rounded-2xl bg-primary px-6 py-5 text-primary-foreground shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl"
      >
        <span>
          <span className="block font-[family-name:var(--font-display)] text-2xl font-semibold">Browse all actors &amp; directors</span>
          <span className="block text-sm opacity-80">Rank by this season, IMDb, Rotten Tomatoes, box office and more</span>
        </span>
        <Users className="size-8 shrink-0 transition group-hover:scale-110" />
      </Link>

      <Row title={`Top actors of ${year}`} href="/talent/browse" people={season.actors.filter((p) => p.points).slice(0, 6).map(pts)} />
      <Row title={`Top directors of ${year}`} href="/talent/browse?role=director" people={season.directors.filter((p) => p.points).slice(0, 6).map(pts)} />
      {directorsReady && <Row title="Best-rated directors" href="/talent/browse?role=director&sort=imdb" people={topDirectors.map((r) => ({ ...r, stat: `${r.imdb?.toFixed(1)} IMDb avg` }))} />}
      {actorsReady && <Row title="Critics' favorite actors" href="/talent/browse?sort=rt" people={criticsActors.map((r) => ({ ...r, stat: `${r.rt}% RT avg` }))} />}
      {actorsReady && <Row title="Box office stars" href="/talent/browse?sort=boxoffice" people={boxStars.map((r) => ({ ...r, stat: money(r.boxoffice) }))} />}
      {directorsReady && <Row title="Biggest box office directors" href="/talent/browse?role=director&sort=boxoffice" people={boxDirectors.map((r) => ({ ...r, stat: money(r.boxoffice) }))} />}
    </main>
  );
}
