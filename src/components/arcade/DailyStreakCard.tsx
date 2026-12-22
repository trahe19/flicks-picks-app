"use client";

import { useSyncExternalStore } from "react";
import { Check, Dices, Flame } from "lucide-react";
import { readStreak, dayKey } from "@/utils/streak";
import { NeonTile } from "@/components/arcade/NeonTile";

const subscribe = () => () => {};
const serverSnapshot = () => JSON.stringify({ count: 0, best: 0, last: null });

/** Daily GOAT Draft tile with the player's Arcade streak (account days + this device). */
export function DailyStreakCard({ playedDays = [] }: { className?: string; playedDays?: string[] }) {
  const streak = JSON.parse(
    useSyncExternalStore(subscribe, () => JSON.stringify(readStreak(playedDays)), serverSnapshot),
  ) as ReturnType<typeof readStreak>;
  const playedToday = streak.last === dayKey();
  return (
    <NeonTile
      href="/arcade/goat"
      icon={Dices}
      color="#f5b942"
      title="GOAT Draft"
      line={playedToday ? "Done today. New spins at midnight." : "Today's spins are live"}
      badge={
        <span className="inline-flex items-center gap-1">
          {playedToday ? <Check className="size-3.5" /> : <Flame className={streak.count ? "size-3.5 fill-orange-500 text-orange-500" : "size-3.5"} />}
          {streak.count}-day streak
        </span>
      }
    />
  );
}
