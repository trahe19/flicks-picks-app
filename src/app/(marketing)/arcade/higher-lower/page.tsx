import type { Metadata } from "next";
import { DailyPage } from "@/components/arcade/daily/DailyPage";
import { HiloGame } from "@/components/arcade/daily/HiloGame";
import { hiloRunAction } from "@/app/actions/daily-games";
import { dayKey } from "@/utils/streak";

export const metadata: Metadata = { title: "Higher or Lower · Arcade" };
export const dynamic = "force-dynamic";

export default async function HigherLowerPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const practice = (await searchParams).mode === "practice";
  const day = dayKey(new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" })));
  // eslint-disable-next-line react-hooks/purity -- a fresh practice run on every visit is the point
  const run = await hiloRunAction(practice ? `p-${Math.random().toString(36).slice(2, 12)}` : day);
  return (
    <DailyPage
      tab="hilo"
      href="/arcade/higher-lower"
      title="Higher or Lower"
      how="Box office or critics score: did the next movie beat the last one? Keep going until you miss. One run a day."
      practiceHow="Unlimited runs. Practice doesn't count toward your stats or streak."
      practice={practice}
    >
      <HiloGame key={practice ? "p" : day} day={day} run={run} practice={practice} />
    </DailyPage>
  );
}
