import type { Metadata } from "next";
import { DailyPage } from "@/components/arcade/daily/DailyPage";
import { GridGame } from "@/components/arcade/daily/GridGame";
import { getAllTimePosters } from "@/services/all-time.service";
import { GRID_GUESSES, gridFor } from "@/utils/daily-games";
import { dayKey } from "@/utils/streak";

export const metadata: Metadata = { title: "Movie Grid · Arcade" };
export const dynamic = "force-dynamic";

export default async function GridPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const practice = (await searchParams).mode === "practice";
  const day = dayKey(new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" })));
  const grid = gridFor(day);
  const posters = await getAllTimePosters().catch(() => ({}));
  return (
    <DailyPage
      tab="grid"
      href="/arcade/grid"
      title="Movie Grid"
      how={`Fill each square with a movie that fits its row and column. ${GRID_GUESSES} guesses, no repeats. Rarer picks score better.`}
      practiceHow="A new grid every time. Practice doesn't count toward your stats or streak."
      practice={practice}
    >
      <GridGame key={practice ? "p" : day} day={day} rowKeys={grid.rows.map((r) => r.key)} colKeys={grid.cols.map((c) => c.key)} posters={posters} practice={practice} />
    </DailyPage>
  );
}
