"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { Flame, Check } from "lucide-react";
import { readStreak, dayKey } from "@/utils/streak";
import { cn } from "@/lib/utils";

const subscribe = () => () => {};
const snapshot = () => JSON.stringify(readStreak());
const serverSnapshot = () => JSON.stringify({ count: 0, best: 0, last: null });

/** Slim nudge on the Fantasy page: keep your daily GOAT Draft streak alive. */
export function StreakReminder() {
  const streak = JSON.parse(useSyncExternalStore(subscribe, snapshot, serverSnapshot)) as ReturnType<typeof readStreak>;
  const playedToday = streak.last === dayKey();

  return (
    <Link
      href="/arcade/goat"
      className={cn(
        "flex items-center gap-3 rounded-xl px-4 py-3 text-sm transition",
        playedToday ? "bg-card ring-1 ring-white/8 hover:ring-primary/50" : "bg-primary text-primary-foreground hover:opacity-95",
      )}
    >
      <Flame className={cn("size-5 shrink-0", streak.count > 0 && "fill-orange-500 text-orange-600")} />
      <span className="min-w-0 flex-1">
        <span className="font-bold">{streak.count}-day streak</span>
        <span className={cn(playedToday ? "text-muted-foreground" : "opacity-85")}>
          {playedToday
            ? " · Today's GOAT Draft is done. New spins at midnight."
            : streak.count > 0
              ? " · Play today's GOAT Draft to keep it alive."
              : " · Play today's GOAT Draft in the Arcade to start one."}
        </span>
      </span>
      <span className="shrink-0 font-semibold">{playedToday ? <Check className="size-4" /> : "Play →"}</span>
    </Link>
  );
}
