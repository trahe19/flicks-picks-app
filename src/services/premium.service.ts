/** Premium status. SERVER-ONLY. */
import { createAdminClient } from "@/lib/supabase/admin";
import { FREE_GUILD_LIMIT, PREMIUM_GUILD_LIMIT } from "@/utils/premium";

export async function isPremium(userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  const { data } = await createAdminClient().from("profiles").select("is_premium, is_admin").eq("id", userId).maybeSingle();
  return !!(data?.is_premium || data?.is_admin);
}

export async function premiumIds(userIds: string[]): Promise<Set<string>> {
  if (!userIds.length) return new Set();
  const { data } = await createAdminClient().from("profiles").select("id").in("id", userIds).eq("is_premium", true);
  return new Set((data ?? []).map((p) => p.id));
}

/** Admin: turn Premium on or off (also moves the guild limit). */
export async function setPremium(userId: string, on: boolean): Promise<void> {
  const { error } = await createAdminClient()
    .from("profiles")
    .update({ is_premium: on, premium_since: on ? new Date().toISOString() : null, guild_limit: on ? PREMIUM_GUILD_LIMIT : FREE_GUILD_LIMIT })
    .eq("id", userId);
  if (error) throw new Error(error.message);
}
