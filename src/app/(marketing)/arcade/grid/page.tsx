import type { Metadata } from "next";
import { DailyPage } from "@/components/arcade/daily/DailyPage";
import { GridGame } from "@/components/arcade/daily/GridGame";
import { getGuessList } from "@/services/arcade-pool.service";
import { gridDaily } from "@/app/actions/daily-games";
import { GRID_GUESSES } from "@/utils/daily-games";
import { easternDay } from "@/utils/streak";

export const metadata: Metadata = { title: "Movie Grid · Arcade" };
export const dynamic = "force-dynamic";

export default async function GridPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const practice = (await searchParams).mode === "practice";
  const day = easternDay();
  const [grid, options] = await Promise.all([gridDaily(day), getGuessList()]);
  return (
    <DailyPage
      tab="grid"
      duel="grid"
      href="/arcade/grid"
      title="Movie Grid"
      how={`Fill each square with a movie that fits its row and column. ${GRID_GUESSES} guesses, no repeats. Rarer picks score better.`}
      practiceHow="A new grid every time. Practice doesn't count toward your stats or streak."
      practice={practice}
    >
      <GridGame key={practice ? "p" : day} day={day} daily={grid} options={options} practice={practice} />
    </DailyPage>
  );
}
