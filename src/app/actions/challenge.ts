"use server";

import { setCaption } from "@/services/recast.service";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { saveEntry } from "@/services/challenge.service";
import { submitPractice, recordGoatDaily, recordQuizDaily, getQuizDaily, shareArcade, type PracticeResult, type ShareGame } from "@/services/arcade-stats.service";
import { isPremium } from "@/services/premium.service";
import type { PickInput } from "@/utils/challenge";
import { friendPosted } from "@/services/notifications.service";
import { after } from "next/server";

export async function saveChallengeAction(month: string, picks: PickInput[]): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in to play." };
  try {
    await saveEntry(user.id, month, picks);
    revalidatePath(`/arcade/monthly/${month}`);
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't save your lineup." };
  }
}

/** Premium practice: score a lineup for a past month against its best possible lineup. */
export async function practiceAction(month: string, picks: PickInput[]): Promise<{ error?: string; result?: PracticeResult }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in to play." };
  if (!(await isPremium(user.id))) return { error: "Practice is part of Premium." };
  try {
    return { result: await submitPractice(user.id, month, picks) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't score that lineup." };
  }
}

/** Daily GOAT Draft: keep today's best score for the profile stats. */
export async function recordGoatAction(day: string, score: number, roster?: Record<string, string | null>, accuracy?: number | null): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) await recordGoatDaily(user.id, day, score, roster, accuracy);
}

/** Daily Movie Quiz: save today's score for the profile stats (first finish counts). */
export async function recordQuizAction(day: string, score: number): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) await recordQuizDaily(user.id, day, score);
}

/** Your saved Movie Quiz score for a day (what counts), or null. */
export async function myQuizScoreAction(day: string): Promise<number | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user ? getQuizDaily(user.id, day).catch(() => null) : null;
}

/** Share a finished Arcade round to the Lobby. */
const SHARED: Record<ShareGame, string> = {
  quiz_daily: "shared their Movie Quiz score",
  goat_daily: "shared their GOAT Draft team",
  monthly_practice: "shared a monthly challenge result",
  frames_daily: "shared their Frame by Frame result",
  grid_daily: "shared their Movie Grid",
  hilo_daily: "shared their Higher or Lower streak",
  box_office: "shared their Box Office Call record",
  oscar_ballot: "shared their Awards Ballot",
};

export async function shareArcadeAction(game: ShareGame, roundKey: string, detail?: string, caption?: string): Promise<{ id?: string; error?: string }> {
  if (!(game in SHARED) || !/^[\w-]{4,10}$/.test(roundKey)) return { error: "Couldn't share that." };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in to share to the Lobby." };
  try {
    const id = await shareArcade(user.id, game, roundKey, detail);
    if (caption?.trim()) await setCaption(user.id, "post", id, caption).catch(() => {});
    after(() => friendPosted(user.id, id, SHARED[game]));
    revalidatePath("/lobby");
    return { id };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't share that." };
  }
}
