"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { savePrediction } from "@/services/predictions.service";

export async function predictAction(movieId: string, predictedUsd: number): Promise<{ error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please sign in again." };
  try {
    await savePrediction(user.id, movieId, predictedUsd);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Something went wrong." };
  }
  revalidatePath("/arcade/box-office");
  return {};
}
