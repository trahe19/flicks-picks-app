"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { dayKey } from "@/utils/streak";
import { playedTodayAction } from "@/app/actions/daily-games";

// One look-up for all the cards on the page (refreshed after a minute, e.g. coming back from a game).
let onAccount: { at: number; games: Promise<string[]> } | null = null;
const accountPlayed = () => {
  if (!onAccount || Date.now() - onAccount.at > 60_000) onAccount = { at: Date.now(), games: playedTodayAction().catch(() => []) };
  return onAccount.games;
};

export type DailyGame = "goat" | "quiz" | "frames" | "grid" | "hilo";

/** Did this device finish today's game? (Each game keeps its own save.) */
function playedToday(game: DailyGame): boolean {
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
      return !!localStorage.getItem(`goat-daily-${nyDay}`);
    case "quiz":
      return !!read(`quiz-daily-${nyDay}`)?.done;
    case "hilo":
      return !!read(`hilo2:${nyDay}`)?.over;
    case "frames": {
      const g = read(`frames2:${nyDay}`)?.guesses as Array<{ correct: boolean }> | undefined;
      return !!g && (g.some((x) => x.correct) || g.length >= 6);
    }
    case "grid": {
      const s = read(`grid2:${nyDay}`);
      return !!s && (s.used >= 9 || Object.keys(s.picks ?? {}).length === 9);
    }
  }
}

/** "Played today" once today's daily is done, on this device or on your account; otherwise the fallback. */
export function PlayedChip({ game, fallback }: { game: DailyGame; fallback: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    let live = true;
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- this device's saves, read after mount
      if (playedToday(game)) setDone(true);
    } catch {}
    void accountPlayed().then((games) => {
      if (live && games.includes(game)) setDone(true);
    });
    return () => {
      live = false;
    };
  }, [game]);
  return done ? (
    <span className="inline-flex items-center gap-1 text-primary"><Check className="size-3" /> Played today</span>
  ) : (
    <span>{fallback}</span>
  );
}
