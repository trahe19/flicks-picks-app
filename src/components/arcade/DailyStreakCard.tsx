"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { Flame, Check } from "lucide-react";
import { readStreak, dayKey } from "@/utils/streak";
import { cn } from "@/lib/utils";

const subscribe = () => () => {};
const serverSnapshot = () => JSON.stringify({ count: 0, best: 0, last: null });

/** "Today's GOAT Draft" card with the player's daily Arcade streak (account days + this device). */
export function DailyStreakCard({ className, playedDays = [] }: { className?: string; playedDays?: string[] }) {
  const streak = JSON.parse(
    useSyncExternalStore(subscribe, () => JSON.stringify(readStreak(playedDays)), serverSnapshot),
  ) as ReturnType<typeof readStreak>;
  const playedToday = streak.last === dayKey();

  return (
    <Link
      href="/arcade/goat"
      className={cn(
        "group flex flex-col justify-between rounded-2xl border bg-card/40 p-5 transition hover:border-primary",
        className,
      )}
    >
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Daily GOAT Draft</p>
        <p className="mt-1 text-xl font-bold">
          {playedToday ? "Done for today" : streak.count > 0 ? "Keep your streak alive" : "Today's draft is live"}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {playedToday ? "New spins drop at midnight." : "10 picks, all-time movies, same spins for everyone."}
        </p>
      </div>
      <div className="mt-4 flex items-center justify-between">
        <span className="flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">
          <Flame className={cn("size-4", streak.count > 0 && "fill-orange-500 text-orange-500")} />
          {streak.count}-day streak
        </span>
        <span className="flex items-center gap-1 text-sm font-semibold text-primary group-hover:underline">
          {playedToday ? <><Check className="size-4" /> Played</> : "Play →"}
        </span>
      </div>
    </Link>
  );
}
