"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getProfileById } from "@/services/auth.service";
import { runDailyJob, type DailyJobResult } from "@/services/jobs.service";

async function assertAppAdmin(): Promise<string | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return "Not signed in";
  const profile = await getProfileById(user.id);
  return profile?.is_admin ? null : "Admins only";
}

export async function runUpdateNowAction(
  forceCatalog: boolean
): Promise<{ error?: string; result?: DailyJobResult }> {
  const denied = await assertAppAdmin();
  if (denied) return { error: denied };
  try {
    const result = await runDailyJob({ forceCatalog });
    revalidatePath("/admin/movies");
    return { result };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Update failed" };
  }
}
