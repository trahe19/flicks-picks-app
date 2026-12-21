"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfileById } from "@/services/auth.service";
import { createSimulation, deleteSimulation } from "@/services/simulation.service";

async function adminId(): Promise<string> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !(await getProfileById(user.id))?.is_admin) throw new Error("Admins only");
  return user.id;
}

export async function createSimulationAction(_: { error?: string } | null, formData: FormData): Promise<{ error?: string }> {
  let guildId: string;
  const draft = formData.get("draft") === "auto" ? "auto" : "live";
  const friends = formData.get("who") === "friends";
  try {
    guildId = await createSimulation({
      ownerId: await adminId(),
      season: Number(formData.get("season")),
      startMonth: Number(formData.get("startMonth")),
      bots: Number(formData.get("bots")),
      talent: formData.get("talent") === "on",
      draft: friends ? "live" : draft,
      friends,
    });
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't create the simulation." };
  }
  // With friends: land on the guild page, where the invite code and the Start draft button are.
  redirect(friends ? `/guilds/${guildId}` : draft === "live" ? `/guilds/${guildId}/draft` : `/guilds/${guildId}/lineup`);
}

export async function deleteSimulationAction(formData: FormData): Promise<void> {
  const id = await adminId();
  await deleteSimulation(String(formData.get("guildId")), id, true);
  revalidatePath("/admin/simulate");
}
