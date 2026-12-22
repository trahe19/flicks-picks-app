"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { saveEntry } from "@/services/challenge.service";
import { submitPractice, recordGoatDaily, type PracticeResult } from "@/services/arcade-stats.service";
import { isPremium } from "@/services/premium.service";
import type { PickInput } from "@/utils/challenge";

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
export async function recordGoatAction(day: string, score: number): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) await recordGoatDaily(user.id, day, score);
}
