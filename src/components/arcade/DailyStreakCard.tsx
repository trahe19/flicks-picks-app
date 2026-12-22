"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { Flame, Gamepad2, Check } from "lucide-react";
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
        "group relative flex flex-col justify-between overflow-hidden rounded-2xl bg-primary p-5 text-primary-foreground shadow-lg transition hover:-translate-y-0.5",
        className,
      )}
    >
      <Gamepad2 className="absolute -right-4 -top-4 size-28 opacity-15" />
      <div>
        <p className="text-sm font-medium opacity-75">Daily GOAT Draft</p>
        <p className="mt-1 text-2xl font-black leading-tight">
          {playedToday ? "Done for today" : streak.count > 0 ? "Keep your streak alive" : "Today's draft is live"}
        </p>
        <p className="mt-1 text-sm font-medium opacity-80">
          {playedToday ? "New spins drop at midnight." : "10 picks, all-time movies, same spins for everyone."}
        </p>
      </div>
      <div className="mt-4 flex items-center justify-between">
        <span className="flex items-center gap-1.5 rounded-full bg-black/15 px-3 py-1 text-sm font-bold">
          <Flame className={cn("size-4", streak.count > 0 && "fill-orange-500 text-orange-600")} />
          {streak.count}-day streak
        </span>
        <span className="flex items-center gap-1 text-sm font-bold group-hover:underline">
          {playedToday ? <><Check className="size-4" /> Played</> : "Play →"}
        </span>
      </div>
    </Link>
  );
}
