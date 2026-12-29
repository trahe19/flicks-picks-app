/**
 * Guild chat: trash talk for the whole season, plus moments the app drops in (trades, Vault claims,
 * weekly recaps). SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { notify } from "@/services/notifications.service";

export interface ChatMessage {
  id: string;
  user_id: string | null;
  name: string;
  body: string;
  created_at: string;
  /** "event" = posted by the app (no reply box of its own; shown as a moment). */
  kind: "chat" | "event";
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => createAdminClient() as unknown as { from: (t: string) => any };

async function assertMember(guildId: string, userId: string) {
  const { data } = await createAdminClient().from("guild_critics").select("critic_id").eq("guild_id", guildId).eq("critic_id", userId).maybeSingle();
  if (!data) throw new Error("Only league members can chat here.");
}

export async function getMessages(guildId: string, userId: string, limit = 80): Promise<ChatMessage[]> {
  await assertMember(guildId, userId);
  const q = (cols: string) => db().from("guild_messages").select(cols).eq("guild_id", guildId).order("created_at", { ascending: false }).limit(limit);
  const first = await q("id, user_id, body, created_at, kind, profiles(display_name)");
  // (Before the chat update reaches the database there's no kind column: read it the old way.)
  const { data } = first.error ? await q("id, user_id, body, created_at, profiles(display_name)") : first;
  type R = { id: string; user_id: string | null; body: string; created_at: string; kind?: string; profiles: { display_name: string } | null };
  return ((data ?? []) as R[]).reverse().map((m) => ({
    id: m.id,
    user_id: m.user_id,
    name: m.profiles?.display_name ?? (m.kind === "event" ? "FlicksPicks" : "Critic"),
    body: m.body,
    created_at: m.created_at,
    kind: m.kind === "event" ? "event" : "chat",
  }));
}

/** Everyone else in the guild hears about new messages (at most one alert per 15 minutes per guild). */
async function tellGuild(guildId: string, exceptId: string | null, title: string, body: string) {
  const admin = createAdminClient();
  const [{ data: members }, { data: g }] = await Promise.all([
    admin.from("guild_critics").select("critic_id, profiles!inner(is_bot)").eq("guild_id", guildId).eq("profiles.is_bot", false),
    admin.from("guilds").select("name, is_simulation").eq("id", guildId).maybeSingle(),
  ]);
  if (g?.is_simulation) return;
  const slot = Math.floor(Date.now() / (15 * 60 * 1000));
  const ids = (members ?? []).map((m) => m.critic_id).filter((id) => id !== exceptId);
  if (!ids.length) return;
  await notify(
    ids.map((userId) => ({ userId, kind: "guild_chat", title: `${g?.name ?? "Your guild"}: ${title}`, body: body.slice(0, 140), href: `/guilds/${guildId}/chat`, dedupeKey: `chat:${guildId}:${slot}` })),
    admin,
  );
}

export async function postMessage(guildId: string, userId: string, body: string): Promise<void> {
  await assertMember(guildId, userId);
  const text = body.trim().slice(0, 500);
  if (!text) return;
  const { error } = await db().from("guild_messages").insert({ guild_id: guildId, user_id: userId, body: text });
  if (error) throw new Error(error.message);
  const { data: p } = await createAdminClient().from("profiles").select("display_name").eq("id", userId).maybeSingle();
  await tellGuild(guildId, userId, `${p?.display_name ?? "Someone"} said`, text).catch(() => {});
}

/** A moment from the app ("Tyler claimed Dune from the Vault"). Best-effort: never breaks the action. */
export async function postEvent(guildId: string, actorId: string | null, body: string, opts: { alert?: boolean } = {}): Promise<void> {
  try {
    await db().from("guild_messages").insert({ guild_id: guildId, user_id: actorId, body: body.slice(0, 500), kind: "event" });
    if (opts.alert !== false) await tellGuild(guildId, actorId, "New in your guild", body);
  } catch {
    // the moment is a nice-to-have
  }
}
