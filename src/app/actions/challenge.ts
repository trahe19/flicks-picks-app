"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { saveEntry } from "@/services/challenge.service";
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
