"use server";

// Kept so old builds' calls still land; the ballot itself lives in /arcade/ballot.

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { savePick } from "@/services/ballots.service";

export async function ballotPickAction(season: number, category: string, resultId: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please sign in." };
  try {
    await savePick(user.id, season, category, resultId);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't save that pick." };
  }
  revalidatePath("/arcade/ballot");
  return {};
}
