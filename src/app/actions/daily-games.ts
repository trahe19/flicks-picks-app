"use server";

import { createClient } from "@/lib/supabase/server";
import { framesAnswer, framesPractice, hiloChain, movieLabel, type HiloStep } from "@/utils/daily-games";
import { getArcadePool } from "@/services/arcade-pool.service";
import { getFramesStills } from "@/services/frames.service";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Frame by Frame: is this guess right? (Checked here, so the answer never sits in the page.) */
export async function framesGuessAction(day: string, guessId: string, practiceSeed?: string): Promise<{ correct: boolean }> {
  if (!DAY.test(day)) return { correct: false };
  const pool = await getArcadePool();
  const answer = practiceSeed ? framesPractice(practiceSeed, day, pool) : framesAnswer(day, pool);
  return { correct: answer.id === guessId };
}

/** Frame by Frame: the answer, once you've got it or run out of tries. */
export async function framesRevealAction(day: string, practiceSeed?: string): Promise<{ id: string; label: string; poster: string | null; director: string; lead: string } | null> {
  if (!DAY.test(day)) return null;
  const pool = await getArcadePool();
  const m = practiceSeed ? framesPractice(practiceSeed, day, pool) : framesAnswer(day, pool);
  return { id: m.id, label: movieLabel(m), poster: m.poster, director: m.director, lead: m.lead };
}

/** Frame by Frame practice: a new movie's stills. */
export async function framesPracticeAction(day: string, seed: string): Promise<string[]> {
  if (!DAY.test(day) || !/^[a-z0-9-]{4,40}$/i.test(seed)) return [];
  const m = framesPractice(seed, day, await getArcadePool());
  return getFramesStills(m.id, m.tmdbId);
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


/** Movie Grid: how rare each of your picks was today. */
export async function gridRarityAction(day: string, picks: Record<string, string>): Promise<{ players: number; pct: Record<string, number> }> {
  if (!DAY.test(day)) return { players: 0, pct: {} };
  const { gridRarity } = await import("@/services/arcade-stats.service");
  return gridRarity(day, picks).catch(() => ({ players: 0, pct: {} }));
}

/** Higher or Lower: a chain of comparisons plus just the movies it uses. */
export interface HiloMovie { id: string; title: string; year: number; adj: number; rt: number; poster: string | null }
export async function hiloRunAction(seed: string): Promise<{ steps: HiloStep[]; movies: Record<string, HiloMovie> }> {
  if (!/^[a-z0-9:-]{4,40}$/i.test(seed)) return { steps: [], movies: {} };
  const pool = await getArcadePool();
  const steps = hiloChain(seed, 60, pool);
  const need = new Set(steps.flatMap((s) => [s.a, s.b]));
  const movies: Record<string, HiloMovie> = {};
  for (const m of pool) if (need.has(m.id)) movies[m.id] = { id: m.id, title: m.title, year: m.year, adj: m.adj, rt: m.rt, poster: m.poster };
  return { steps, movies };
}
