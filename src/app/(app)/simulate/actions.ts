"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createSimulation } from "@/services/simulation.service";
import { isPremium } from "@/services/premium.service";
import { simSeasons } from "@/utils/premium";

/** Anyone signed in can practice: free replays last season, Premium goes back to 2015. */
export async function startSimulationAction(_: { error?: string } | null, formData: FormData): Promise<{ error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in first." };
  const season = Number(formData.get("season"));
  if (!simSeasons(await isPremium(user.id)).includes(season)) return { error: "Older seasons are part of Premium." };
  const draft = formData.get("draft") === "auto" ? "auto" : "live";
  const friends = formData.get("who") === "friends";
  let guildId: string;
  try {
    guildId = await createSimulation({
      ownerId: user.id,
      season,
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
