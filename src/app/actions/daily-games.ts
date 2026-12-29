"use server";

import { createClient } from "@/lib/supabase/server";
import { byId, framesAnswer, framesPractice, movieLabel } from "@/utils/daily-games";
import { getAllTimePosters } from "@/services/all-time.service";
import { getFramesStills } from "@/services/frames.service";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Frame by Frame: is this guess right? (Checked here, so the answer never sits in the page.) */
export async function framesGuessAction(day: string, guessId: string, practiceSeed?: string): Promise<{ correct: boolean }> {
  if (!DAY.test(day)) return { correct: false };
  const answer = practiceSeed ? framesPractice(practiceSeed, day) : framesAnswer(day);
  return { correct: answer.id === guessId };
}

/** Frame by Frame: the answer, once you've got it or run out of tries. */
export async function framesRevealAction(day: string, practiceSeed?: string): Promise<{ id: string; label: string; poster: string | null; director: string; lead: string } | null> {
  if (!DAY.test(day)) return null;
  const m = practiceSeed ? framesPractice(practiceSeed, day) : framesAnswer(day);
  const posters = await getAllTimePosters().catch(() => ({}) as Record<string, string>);
  return { id: m.id, label: movieLabel(m), poster: posters[m.id] ?? null, director: m.director, lead: m.lead };
}

/** Frame by Frame practice: a new movie's stills. */
export async function framesPracticeAction(day: string, seed: string): Promise<string[]> {
  if (!DAY.test(day) || !/^[a-z0-9-]{4,40}$/i.test(seed)) return [];
  return getFramesStills(framesPractice(seed, day).id);
}

/** Daily result for the profile stats (signed-in players; the first finish of the day counts). */
export async function recordDailyGameAction(game: "frames_daily" | "grid_daily" | "hilo_daily", day: string, score: number, picks?: unknown): Promise<void> {
  if (!DAY.test(day) || !Number.isFinite(score) || score < 0 || score > 1000) return;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const { recordDailyGame } = await import("@/services/arcade-stats.service");
  await recordDailyGame(user.id, game, day, score, picks).catch(() => {});
}

export async function movieTitle(id: string): Promise<string | null> {
  const m = byId.get(id);
  return m ? movieLabel(m) : null;
}

/** Movie Grid: how rare each of your picks was today. */
export async function gridRarityAction(day: string, picks: Record<string, string>): Promise<{ players: number; pct: Record<string, number> }> {
  if (!DAY.test(day)) return { players: 0, pct: {} };
  const { gridRarity } = await import("@/services/arcade-stats.service");
  return gridRarity(day, picks).catch(() => ({ players: 0, pct: {} }));
}
