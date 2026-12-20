import type { Metadata } from "next";
import { ArcadeTabs } from "@/components/arcade/ArcadeTabs";
import { AllTimeGreats } from "@/components/arcade/AllTimeGreats";
import Link from "next/link";
import { AllTimePeople } from "@/components/arcade/AllTimePeople";
import { getAllTimePosters, getPeoplePhotos } from "@/services/all-time.service";
import { rankedAllTime, rankedAllTimePeople, type Era } from "@/utils/goat";
import { movieHof } from "@/utils/hall-of-fame";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "All-Time Greats" };
export const revalidate = 3600;

const VIEWS = [
  { key: "movies", label: "Movies" },
  { key: "directors", label: "Directors" },
  { key: "actors", label: "Actors" },
  { key: "women-directors", label: "Women directors" },
  { key: "women-actors", label: "Leading women" },
] as const;
type View = (typeof VIEWS)[number]["key"];

const ERAS: { key: Era; label: string; note: string }[] = [
  { key: "all", label: "All time", note: "" },
  { key: "golden", label: "Golden Era", note: "Before 1980" },
  { key: "newgen", label: "New Gen", note: "1980 on" },
];

function href(view: View, era: Era) {
  const p = new URLSearchParams();
  if (view !== "movies") p.set("view", view);
  if (era !== "all") p.set("era", era);
  return `/arcade/greats${p.size ? `?${p}` : ""}`;
}

export default async function AllTimeGreatsPage({ searchParams }: { searchParams: Promise<{ view?: string; era?: string }> }) {
  const sp = await searchParams;
  const view: View = (VIEWS.find((v) => v.key === sp.view)?.key ?? "movies") as View;
  const era: Era = sp.era === "golden" || sp.era === "newgen" ? sp.era : "all";
  const women = view.startsWith("women");
  const kind = view === "directors" || view === "women-directors" ? "director" : "actor";
  const people = view === "movies" ? [] : rankedAllTimePeople(kind, { era: women ? "all" : era, women });
  const movies = view === "movies" ? rankedAllTime(era) : [];
  const hofIds = movies.filter((m) => movieHof(m.title, m.year)).map((m) => m.id);
  const [posters, photos] = await Promise.all([
    view === "movies" ? getAllTimePosters() : Promise.resolve({}),
    view === "movies" ? Promise.resolve({}) : getPeoplePhotos(people.slice(0, 50).map((p) => p.name)),
  ]);

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-10">
      <ArcadeTabs active="greats" />
      <header className="space-y-2 text-center">
        <h1 className="text-5xl font-semibold">All-Time Greats</h1>
        <p className="mx-auto max-w-xl text-muted-foreground">
          The FlicksPicks Hall of Fame: box office (in today&apos;s dollars), critics, audiences and Oscars rolled into one
          score. The top 10 of each era go gold. Argue with your friends accordingly.
        </p>
      </header>
      <nav className="mx-auto flex max-w-full gap-1 overflow-x-auto rounded-full bg-card p-1 ring-1 ring-white/8 sm:w-fit">
        {VIEWS.map((t) => (
          <Link
            key={t.key}
            href={href(t.key, women || t.key.startsWith("women") ? "all" : era)}
            className={cn("shrink-0 rounded-full px-4 py-1.5 text-sm font-medium", view === t.key ? "bg-white/10 text-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {!women && (
        <nav className="flex justify-center gap-2">
          {ERAS.map((e) => (
            <Link
              key={e.key}
              href={href(view, e.key)}
              className={cn(
                "rounded-full border px-4 py-1.5 text-sm",
                era === e.key ? "border-amber-300/70 bg-amber-300/10 text-foreground" : "border-white/10 text-muted-foreground hover:text-foreground",
              )}
            >
              {e.label}
              {e.note && <span className="ml-1.5 text-xs text-muted-foreground">{e.note}</span>}
            </Link>
          ))}
        </nav>
      )}
      {view === "movies" ? (
        <AllTimeGreats movies={movies} posters={posters} hofIds={hofIds} />
      ) : (
        <AllTimePeople
          people={people}
          photos={photos}
          kind={kind}
          blurb={
            women
              ? `Women ${kind === "director" ? "directors" : "who led or co-led"} the movies on our All-Time list, ranked by the combined score of those movies.`
              : undefined
          }
        />
      )}
    </main>
  );
}
