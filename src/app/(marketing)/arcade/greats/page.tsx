import type { Metadata } from "next";
import { ArcadeTabs } from "@/components/arcade/ArcadeTabs";
import { AllTimeGreats } from "@/components/arcade/AllTimeGreats";
import Link from "next/link";
import { AllTimePeople } from "@/components/arcade/AllTimePeople";
import { getAllTimePosters, getPeoplePhotos } from "@/services/all-time.service";
import { rankedAllTime, rankedAllTimePeople } from "@/utils/goat";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "All-Time Greats" };
export const revalidate = 3600;

const VIEWS = [
  { key: "movies", label: "Movies" },
  { key: "directors", label: "Directors" },
  { key: "actors", label: "Actors" },
] as const;

export default async function AllTimeGreatsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view: v } = await searchParams;
  const view = v === "directors" || v === "actors" ? v : "movies";
  const kind = view === "directors" ? "director" : "actor";
  const people = view === "movies" ? [] : rankedAllTimePeople(kind);
  const [posters, photos] = await Promise.all([
    view === "movies" ? getAllTimePosters() : Promise.resolve({}),
    view === "movies" ? Promise.resolve({}) : getPeoplePhotos(people.slice(0, 50).map((p) => p.name)),
  ]);
  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-10">
      <ArcadeTabs active="greats" />
      <header className="space-y-2 text-center">
        <h1 className="text-4xl font-black tracking-tight sm:text-5xl">
          ALL-TIME <span className="text-primary">GREATS</span>
        </h1>
        <p className="mx-auto max-w-xl text-muted-foreground">
          The FlicksPicks hall of fame: box office (in today&apos;s dollars), critics, audiences and Oscars rolled into one
          score. Argue with your friends accordingly.
        </p>
      </header>
      <nav className="mx-auto flex w-fit gap-1 rounded-full bg-card p-1 ring-1 ring-white/8">
        {VIEWS.map((t) => (
          <Link
            key={t.key}
            href={t.key === "movies" ? "/arcade/greats" : `/arcade/greats?view=${t.key}`}
            className={cn("rounded-full px-4 py-1.5 text-sm font-medium", view === t.key ? "bg-white/10 text-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {view === "movies" ? <AllTimeGreats movies={rankedAllTime()} posters={posters} /> : <AllTimePeople people={people} photos={photos} kind={kind} />}
    </main>
  );
}
