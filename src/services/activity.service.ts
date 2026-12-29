/**
 * League activity feed ("Recent Activity" on guild Home): drafts, Vault wins,
 * drops, trades, joins. SERVER-ONLY. Logging never throws: a missing feed
 * entry must not break the action that triggered it.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { postEvent } from "@/services/chat.service";

export type ActivityKind =
  | "draft_scheduled"
  | "draft_started"
  | "draft_completed"
  | "vault_win"
  | "drop"
  | "trade_proposed"
  | "trade_accepted"
  | "trade_completed"
  | "trade_vetoed"
  | "joined"
  | "note";

export interface ActivityItem {
  id: string;
  kind: ActivityKind;
  message: string;
  actor_id: string | null;
  created_at: string;
}

export async function logActivity(guildId: string, actorId: string | null, kind: ActivityKind, message: string): Promise<void> {
  try {
    await createAdminClient().from("guild_activity").insert({ guild_id: guildId, actor_id: actorId, kind, message });
  } catch {
    // feed is best-effort
  }
  // The same moment drops into the guild chat for people to react to.
  if (kind !== "note") await postEvent(guildId, actorId, message);
}

export async function getActivity(guildId: string, limit = 15): Promise<ActivityItem[]> {
  const { data } = await createAdminClient()
    .from("guild_activity")
    .select("id, kind, message, actor_id, created_at")
    .eq("guild_id", guildId)
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []) as ActivityItem[];
}

/** Display name per critic in a guild: their team name if set, else their profile name. */
export async function guildNames(guildId: string): Promise<Map<string, string>> {
  const { data } = await createAdminClient()
    .from("guild_critics")
    .select("critic_id, team_name, profiles(display_name)")
    .eq("guild_id", guildId);
  type Row = { critic_id: string; team_name: string | null; profiles: { display_name: string } | null };
  return new Map(((data ?? []) as unknown as Row[]).map((r) => [r.critic_id, r.team_name?.trim() || r.profiles?.display_name || "Critic"]));
}

async function titles(ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const { data } = await createAdminClient().from("movies").select("id, title").in("id", ids);
  return new Map((data ?? []).map((m) => [m.id, m.title]));
}

export async function logVaultWin(guildId: string, criticId: string, addId: string, dropId: string | null, amount: number) {
  const [names, t] = await Promise.all([guildNames(guildId), titles([addId, ...(dropId ? [dropId] : [])])]);
  const who = names.get(criticId) ?? "A critic";
  const msg = `${who} claimed ${t.get(addId) ?? "a movie"} from the Vault for $${amount}${dropId ? ` and dropped ${t.get(dropId) ?? "a movie"}` : ""}.`;
  await logActivity(guildId, criticId, "vault_win", msg);
}

export async function logDrop(guildId: string, criticId: string, movieId: string) {
  const [names, t] = await Promise.all([guildNames(guildId), titles([movieId])]);
  await logActivity(guildId, criticId, "drop", `${names.get(criticId) ?? "A critic"} dropped ${t.get(movieId) ?? "a movie"}.`);
}

export async function logTrade(
  guildId: string,
  kind: "trade_accepted" | "trade_completed" | "trade_vetoed",
  a: string,
  b: string,
  aGives: string[],
  bGives: string[]
) {
  const [names, t] = await Promise.all([guildNames(guildId), titles([...aGives, ...bGives])]);
  const list = (ids: string[]) => ids.map((id) => t.get(id) ?? "a movie").join(", ");
  const A = names.get(a) ?? "A critic";
  const B = names.get(b) ?? "a critic";
  const msg =
    kind === "trade_accepted"
      ? `${A} and ${B} agreed to a trade (${list(aGives)} for ${list(bGives)}). It goes through in 24 hours unless the commissioner vetoes it.`
      : kind === "trade_completed"
      ? `Trade complete: ${B} gets ${list(aGives)}, ${A} gets ${list(bGives)}.`
      : `The commissioner vetoed the trade between ${A} and ${B}.`;
  await logActivity(guildId, null, kind, msg);
}

export async function logJoin(guildId: string, criticId: string) {
  const names = await guildNames(guildId);
  await logActivity(guildId, criticId, "joined", `${names.get(criticId) ?? "A new critic"} joined the guild.`);
}
