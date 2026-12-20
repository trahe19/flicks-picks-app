import type { Metadata } from "next";
import Link from "next/link";
import { ArcadeTabs } from "@/components/arcade/ArcadeTabs";
import { GreatsList, type GreatsItem } from "@/components/arcade/GreatsList";
import { getAllTimeLookup, getPeoplePhotos } from "@/services/all-time.service";
import { ERAS, GOAT_RULES, LIST_SIZE, MIN_PEOPLE_MOVIES, QUALIFY, rankedAllTime, rankedAllTimePeople, type Era, type RankedPerson } from "@/utils/goat";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "The FlicksPicks 100",
  description: "The greatest movies, directors and stars of all time, ranked by box office, critics, audiences and Oscars.",
};
export const revalidate = 3600;

const VIEWS = [
  { key: "movies", label: "Movies" },
  { key: "directors", label: "Directors" },
  { key: "actors", label: "Stars" },
  { key: "women", label: "Women in Film" },
] as const;
type View = (typeof VIEWS)[number]["key"];

function href(view: View, era: Era) {
  const p = new URLSearchParams();
  if (view !== "movies") p.set("view", view);
  if (era !== "all" && view !== "women") p.set("era", era);
  return `/arcade/greats${p.size ? `?${p}` : ""}`;
}

export default async function TheFlicksPicks100({ searchParams }: { searchParams: Promise<{ view?: string; era?: string }> }) {
  const sp = await searchParams;
  const view: View = VIEWS.find((v) => v.key === sp.view)?.key ?? "movies";
  const era: Era = ERAS.some((e) => e.key === sp.era) ? (sp.era as Era) : "all";
  const eraInfo = ERAS.find((e) => e.key === era);

  return (
    <main className="mx-auto max-w-5xl space-y-10 px-4 py-10 sm:px-6">
      <ArcadeTabs active="greats" />

      <header className="space-y-3 text-center">
        <p className="text-sm font-medium tracking-wide text-amber-300">The FlicksPicks 100</p>
        <h1 className="text-5xl font-semibold sm:text-6xl">The greatest of all time</h1>
        <p className="mx-auto max-w-2xl text-muted-foreground">
          To get in, critics and audiences both have to love it: {QUALIFY.rt}%+ on Rotten Tomatoes and {QUALIFY.imdb}+ on IMDb.
          Then box office, reviews and Oscars set the order. The top 10 are Platinum, 11–25 are Gold.
        </p>
      </header>

      <nav className="mx-auto flex max-w-full gap-1 overflow-x-auto rounded-full bg-card p-1 ring-1 ring-white/8 sm:w-fit">
        {VIEWS.map((t) => (
          <Link
            key={t.key}
            href={href(t.key, era)}
            className={cn("shrink-0 rounded-full px-4 py-1.5 text-sm font-medium", view === t.key ? "bg-white/10 text-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {view !== "women" && (
        <div className="space-y-2">
          <nav className="flex flex-wrap justify-center gap-2">
            {[{ key: "all" as const, label: "All eras", years: "" }, ...ERAS].map((e) => (
              <Link
                key={e.key}
                href={href(view, e.key)}
                className={cn(
                  "rounded-full border px-4 py-1.5 text-sm",
                  era === e.key ? "border-amber-300/60 bg-amber-300/10 text-foreground" : "border-white/10 text-muted-foreground hover:text-foreground",
                )}
              >
                {e.label}
                {e.years && <span className="ml-1.5 text-xs text-muted-foreground">{e.years}</span>}
              </Link>
            ))}
          </nav>
          {eraInfo && <p className="text-center text-sm text-muted-foreground">{eraInfo.blurb}</p>}
        </div>
      )}

      {view === "movies" && <MoviesView era={era} />}
      {(view === "directors" || view === "actors") && <PeopleView kind={view === "directors" ? "director" : "actor"} era={era} />}
      {view === "women" && <WomenView />}

      <details className="mx-auto max-w-xl rounded-2xl bg-card p-5 text-sm ring-1 ring-white/8">
        <summary className="cursor-pointer font-semibold">How the list works</summary>
        <ul className="mt-3 space-y-1.5 text-muted-foreground">
          <li>
            <span className="text-foreground">Getting in:</span> {QUALIFY.rt}%+ Rotten Tomatoes and {QUALIFY.imdb}+ IMDb. Box office alone can&apos;t buy a spot.
          </li>
          {GOAT_RULES.map((r) => (
            <li key={r.label}>
              <span className="text-foreground">{r.label}:</span> {r.detail}
            </li>
          ))}
          <li>
            <span className="text-foreground">Directors & stars:</span> the combined score of their qualifying movies (co-leads count 60%), minimum {MIN_PEOPLE_MOVIES} movies.
          </li>
          <li>
            <span className="text-foreground">Tiers:</span> Platinum 1–10 and Gold 11–25 on the all-eras list. Those get the shine everywhere on FlicksPicks.
          </li>
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">Numbers are hand-entered and approximate. Missing a classic? Tell us with the Help button.</p>
      </details>
    </main>
  );
}

async function MoviesView({ era }: { era: Era }) {
  const list = rankedAllTime(era);
  const global = new Map(rankedAllTime().map((m, i) => [m.id, i + 1]));
  const lookup = await getAllTimeLookup();
  const items: GreatsItem[] = list.slice(0, LIST_SIZE).map((m, i) => ({
    key: m.id,
    rank: i + 1,
    globalRank: global.get(m.id) ?? null,
    title: m.title,
    sub: `${m.year} · ${m.director}`,
    image: lookup[m.id]?.poster ?? null,
    href: lookup[m.id] ? `/film/${lookup[m.id].tmdbId}` : null,
    score: m.score.total,
  }));
  return <GreatsList items={items} showBands={era === "all"} />;
}

async function toPeopleItems(list: RankedPerson[], kind: "director" | "actor", globalRanks?: Map<string, number>): Promise<GreatsItem[]> {
  const top = list.slice(0, 50);
  const photos = await getPeoplePhotos(top.map((p) => p.name));
  return top.map((p, i) => ({
    key: p.name,
    rank: i + 1,
    globalRank: globalRanks ? (globalRanks.get(p.name) ?? null) : i + 1,
    title: p.name,
    sub: `${p.movies.length} ${kind === "director" ? "directed" : "movies"} · best: ${p.movies[0].title} (${p.movies[0].year})`,
    image: photos[p.name]?.photo ?? null,
    href: photos[p.name] ? `/talent/${photos[p.name].tmdbId}` : null,
    score: p.total,
    round: true,
  }));
}

async function PeopleView({ kind, era }: { kind: "director" | "actor"; era: Era }) {
  const all = rankedAllTimePeople(kind);
  const global = new Map(all.map((p, i) => [p.name, i + 1]));
  const list = era === "all" ? all : rankedAllTimePeople(kind, { era });
  return <GreatsList items={await toPeopleItems(list, kind, global)} showBands={era === "all"} />;
}

async function WomenView() {
  const [directors, stars] = await Promise.all([
    toPeopleItems(rankedAllTimePeople("director", { women: true }).slice(0, 10), "director"),
    toPeopleItems(rankedAllTimePeople("actor", { women: true }).slice(0, 10), "actor"),
  ]);
  // Women's tiers come from their own top 10s (all Gold), so drop the all-eras rank here.
  const plain = (xs: GreatsItem[]) => xs.map((x) => ({ ...x, globalRank: null }));
  return (
    <div className="space-y-6">
      <p className="text-center text-sm text-muted-foreground">The women behind and in front of the camera on our list. Each top 10 goes Gold.</p>
      <div className="grid gap-10 md:grid-cols-2">
        <section>
          <h2 className="mb-2 font-[family-name:var(--font-display)] text-2xl font-semibold text-amber-300">Directors</h2>
          <GreatsList items={plain(directors)} showBands={false} />
        </section>
        <section>
          <h2 className="mb-2 font-[family-name:var(--font-display)] text-2xl font-semibold text-amber-300">Stars</h2>
          <GreatsList items={plain(stars)} showBands={false} />
        </section>
      </div>
    </div>
  );
}
