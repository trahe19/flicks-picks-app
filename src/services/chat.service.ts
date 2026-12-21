/** Guild chat (awards night). SERVER-ONLY. */
import { createAdminClient } from "@/lib/supabase/admin";

export interface ChatMessage {
  id: string;
  user_id: string;
  name: string;
  body: string;
  created_at: string;
}

async function assertMember(guildId: string, userId: string) {
  const { data } = await createAdminClient().from("guild_critics").select("critic_id").eq("guild_id", guildId).eq("critic_id", userId).maybeSingle();
  if (!data) throw new Error("Only league members can chat here.");
}

export async function getMessages(guildId: string, userId: string, limit = 80): Promise<ChatMessage[]> {
  await assertMember(guildId, userId);
  const { data } = await createAdminClient()
    .from("guild_messages")
    .select("id, user_id, body, created_at, profiles(display_name)")
    .eq("guild_id", guildId)
    .order("created_at", { ascending: false })
    .limit(limit);
  type R = { id: string; user_id: string; body: string; created_at: string; profiles: { display_name: string } | null };
  return ((data ?? []) as unknown as R[]).reverse().map((m) => ({ id: m.id, user_id: m.user_id, name: m.profiles?.display_name ?? "Critic", body: m.body, created_at: m.created_at }));
}

export async function postMessage(guildId: string, userId: string, body: string): Promise<void> {
  await assertMember(guildId, userId);
  const text = body.trim().slice(0, 500);
  if (!text) return;
  const { error } = await createAdminClient().from("guild_messages").insert({ guild_id: guildId, user_id: userId, body: text });
  if (error) throw new Error(error.message);
}
