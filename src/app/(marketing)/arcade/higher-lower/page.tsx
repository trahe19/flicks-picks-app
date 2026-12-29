import type { Metadata } from "next";
import { DailyPage } from "@/components/arcade/daily/DailyPage";
import { HiloGame } from "@/components/arcade/daily/HiloGame";
import { getAllTimePosters } from "@/services/all-time.service";

export const metadata: Metadata = { title: "Higher or Lower · Arcade" };
export const revalidate = 3600;

export default async function HigherLowerPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const practice = (await searchParams).mode === "practice";
  const posters = await getAllTimePosters().catch(() => ({}));
  return (
    <DailyPage
      tab="hilo"
      href="/arcade/higher-lower"
      title="Higher or Lower"
      how="Box office or critics score: did the next movie beat the last one? Keep going until you miss. One run a day."
      practiceHow="Unlimited runs. Practice doesn't count toward your stats or streak."
      practice={practice}
    >
      <HiloGame key={practice ? "p" : "d"} posters={posters} practice={practice} />
    </DailyPage>
  );
}
