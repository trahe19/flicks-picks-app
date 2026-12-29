"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { dayKey } from "@/utils/streak";

export type DailyGame = "goat" | "quiz" | "frames" | "grid" | "hilo";

/** Did this device finish today's game? (Each game keeps its own save.) */
function playedToday(game: DailyGame): boolean {
  const d = dayKey();
  const nyDay = dayKey(new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" })));
  const read = (k: string) => {
    try {
      return JSON.parse(localStorage.getItem(k) ?? "null");
    } catch {
      return null;
    }
  };
  switch (game) {
    case "goat":
      return !!localStorage.getItem(`goat-daily-${d}`);
    case "quiz":
      return !!read(`quiz-daily-${d}`)?.done;
    case "hilo":
      return !!read(`hilo:${nyDay}`)?.over;
    case "frames": {
      const g = read(`frames:${nyDay}`)?.guesses as Array<{ correct: boolean }> | undefined;
      return !!g && (g.some((x) => x.correct) || g.length >= 6);
    }
    case "grid": {
      const s = read(`grid:${nyDay}`);
      return !!s && (s.used >= 9 || Object.keys(s.picks ?? {}).length === 9);
    }
  }
}

/** "Played" once today's daily is done on this device; otherwise the fallback label. */
export function PlayedChip({ game, fallback }: { game: DailyGame; fallback: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- this device's saves, read after mount
      setDone(playedToday(game));
    } catch {}
  }, [game]);
  return done ? (
    <span className="inline-flex items-center gap-1 text-primary"><Check className="size-3" /> Played today</span>
  ) : (
    <span>{fallback}</span>
  );
}
