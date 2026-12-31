import type { Metadata } from "next";
import { DailyPage } from "@/components/arcade/daily/DailyPage";
import { FramesGame } from "@/components/arcade/daily/FramesGame";
import { getGuessList } from "@/services/arcade-pool.service";
import { framesDaily } from "@/app/actions/daily-games";
import { FRAMES_TRIES } from "@/utils/daily-games";
import { easternDay } from "@/utils/streak";

export const metadata: Metadata = { title: "Frame by Frame · Arcade" };
export const dynamic = "force-dynamic";

export default async function FramesPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const practice = (await searchParams).mode === "practice";
  // Midnight Eastern for everyone; the day's movie is saved on first open, so it never changes.
  const day = easternDay();
  const [stills, options] = await Promise.all([practice ? [] : framesDaily(day).then((p) => p.stills).catch(() => []), getGuessList()]);
  return (
    <DailyPage
      tab="frames"
      duel="frames"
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
