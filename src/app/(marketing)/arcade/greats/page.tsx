import type { Metadata } from "next";
import { ArcadeTabs } from "@/components/arcade/ArcadeTabs";
import { AllTimeGreats } from "@/components/arcade/AllTimeGreats";
import { getAllTimePosters } from "@/services/all-time.service";
import { rankedAllTime } from "@/utils/goat";

export const metadata: Metadata = { title: "All-Time Greats" };
export const revalidate = 3600;

export default async function AllTimeGreatsPage() {
  const posters = await getAllTimePosters();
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
      <AllTimeGreats movies={rankedAllTime()} posters={posters} />
    </main>
  );
}
