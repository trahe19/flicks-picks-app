"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { advanceSimulation, deleteSimulation, type AdvanceStep } from "@/services/simulation.service";

async function userId(): Promise<string> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in first.");
  return user.id;
}

export async function advanceSimAction(guildId: string, step: AdvanceStep): Promise<{ note?: string; error?: string }> {
  try {
    const { note } = await advanceSimulation(guildId, await userId(), step);
    revalidatePath(`/guilds/${guildId}`, "layout");
    return { note };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't advance the simulation." };
  }
}

export async function deleteSimAction(guildId: string): Promise<{ error?: string }> {
  try {
    await deleteSimulation(guildId, await userId());
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't delete the simulation." };
  }
  redirect("/dashboard");
}
