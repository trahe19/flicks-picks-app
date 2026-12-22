"use client";

import { useSyncExternalStore } from "react";
import { Flame } from "lucide-react";
import { readStreak, streakFrom } from "@/utils/streak";

const subscribe = () => () => {};

/**
 * A player's daily Arcade streak, worked out in the viewer's own time zone. On your own profile
 * it also counts plays saved only on this device.
 */
export function StreakText({ days, own }: { days: string[]; own: boolean }) {
  const count = useSyncExternalStore(
    subscribe,
    () => (own ? readStreak(days) : streakFrom(days)).count,
    () => 0,
  );
  return (
    <span className="inline-flex items-center gap-0.5">
      <Flame className={count > 0 ? "size-3 fill-orange-500 text-orange-500" : "size-3"} />
      {count}-day streak
    </span>
  );
}
