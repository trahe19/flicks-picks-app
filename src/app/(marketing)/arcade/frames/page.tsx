import type { Metadata } from "next";
import { DailyPage } from "@/components/arcade/daily/DailyPage";
import { FramesGame } from "@/components/arcade/daily/FramesGame";
import { getFramesStills } from "@/services/frames.service";
import { getArcadePool } from "@/services/arcade-pool.service";
import { FRAMES_TRIES, framesAnswer } from "@/utils/daily-games";
import { dayKey } from "@/utils/streak";

export const metadata: Metadata = { title: "Frame by Frame · Arcade" };
export const dynamic = "force-dynamic";

export default async function FramesPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const practice = (await searchParams).mode === "practice";
  // The day follows the US East Coast, so everyone gets the new movie at the same moment.
  const day = dayKey(new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" })));
  const pool = await getArcadePool();
  const answer = framesAnswer(day, pool);
  const stills = practice ? [] : await getFramesStills(answer.id, answer.tmdbId).catch(() => []);
  const options = pool.map((m) => [m.id, `${m.title} (${m.year})`] as [string, string]);
  return (
    <DailyPage
      tab="frames"
      href="/arcade/frames"
      title="Frame by Frame"
      how={`Name the movie from a single still. Each miss shows another one, ${FRAMES_TRIES} in all. Same movie for everyone today.`}
      practiceHow="Unlimited movies. Practice doesn't count toward your stats or streak."
      practice={practice}
    >
      <FramesGame key={practice ? "p" : day} day={day} stills={stills} practice={practice} options={options} />
    </DailyPage>
  );
}
