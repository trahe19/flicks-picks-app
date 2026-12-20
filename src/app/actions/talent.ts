"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { followTalent, unfollowTalent } from "@/services/talent-follows.service";

export async function followTalentAction(input: {
  tmdbId: number;
  name: string;
  profileUrl: string | null;
  role: "actor" | "director";
  follow: boolean;
}): Promise<{ error?: string }> {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { error: "Sign in to follow." };
    if (!Number.isInteger(input.tmdbId) || input.tmdbId <= 0) return { error: "Unknown person." };
    const role = input.role === "director" ? "director" : "actor";
    if (input.follow) await followTalent(user.id, { tmdbId: input.tmdbId, name: input.name, profileUrl: input.profileUrl, role });
    else await unfollowTalent(user.id, input.tmdbId);
    revalidatePath("/following");
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Something went wrong." };
  }
}
