/**
 * Practice bots. SERVER-ONLY (service-role client).
 *
 * A bot is a real auth user (profiles.id must reference auth.users) with no
 * password and an unroutable @bots.flickspicks.invalid email, so it can never
 * sign in. Bots join a guild like any critic and draft instantly when they're
 * on the clock (see runBotPicks in draft.service).
 */
import { randomUUID } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export const MAX_GUILD_SIZE = 12;

const BOT_NAMES = [
  "Popcorn Bot", "Reel Robot", "Cinebot 3000", "Box Office Bot", "Critic-O-Matic",
  "Matinee Bot", "Sequel Bot", "Blockbuster Bot", "Indie Bot", "Trailer Bot",
  "Director's Cut Bot", "Spoiler Bot",
];

type Admin = ReturnType<typeof createAdminClient>;

async function draftHasStarted(admin: Admin, guildId: string): Promise<boolean> {
  const { data } = await admin
    .from("drafts")
    .select("status")
    .eq("guild_id", guildId)
    .in("status", ["active", "completed"])
    .limit(1);
  return (data?.length ?? 0) > 0;
}

/** Adds `count` bots to a guild. Caller must have verified the user owns the guild. */
export async function addBotsToGuild(guildId: string, count: number): Promise<{ added: number; error?: string }> {
  const admin = createAdminClient();
  if (await draftHasStarted(admin, guildId)) {
    return { added: 0, error: "Bots can only be added before the draft starts." };
  }

  const { data: members } = await admin
    .from("guild_critics")
    .select("critic_id, profiles(display_name)")
    .eq("guild_id", guildId);
  const current = members?.length ?? 0;
  const room = Math.max(0, MAX_GUILD_SIZE - current);
  const toAdd = Math.min(count, room);
  if (toAdd === 0) return { added: 0, error: `Guilds are capped at ${MAX_GUILD_SIZE} critics.` };

  const usedNames = new Set(
    ((members ?? []) as unknown as Array<{ profiles: { display_name: string } | null }>).map(
      (m) => m.profiles?.display_name
    )
  );
  const names = BOT_NAMES.filter((n) => !usedNames.has(n));

  let added = 0;
  for (let i = 0; i < toAdd; i++) {
    const name = names[i] ?? `Bot ${current + i + 1}`;
    const { data: created, error } = await admin.auth.admin.createUser({
      email: `bot-${randomUUID()}@bots.flickspicks.invalid`,
      email_confirm: true,
      user_metadata: { full_name: name, is_bot: true },
    });
    if (error || !created.user) return { added, error: error?.message ?? "Couldn't create bot" };

    const botId = created.user.id;
    // handle_new_user() trigger already created the profile; flag it as a bot
    await admin.from("profiles").update({ is_bot: true, display_name: name }).eq("id", botId);

    const { error: joinErr } = await admin
      .from("guild_critics")
      .insert({ guild_id: guildId, critic_id: botId, role: "critic" });
    if (joinErr) {
      await admin.auth.admin.deleteUser(botId);
      return { added, error: joinErr.message };
    }
    added++;
  }
  return { added };
}

/** Removes every bot from a guild and deletes the bot accounts (pre-draft only). */
export async function removeBotsFromGuild(guildId: string): Promise<{ removed: number; error?: string }> {
  const admin = createAdminClient();
  if (await draftHasStarted(admin, guildId)) {
    return { removed: 0, error: "Bots can't be removed once the draft has started — they keep their rosters." };
  }
  const { data } = await admin
    .from("guild_critics")
    .select("critic_id, profiles!inner(is_bot)")
    .eq("guild_id", guildId)
    .eq("profiles.is_bot", true);
  const botIds = (data ?? []).map((r) => r.critic_id);

  let removed = 0;
  for (const id of botIds) {
    // Deleting the auth user cascades to profile → guild membership → roster
    const { error } = await admin.auth.admin.deleteUser(id);
    if (!error) removed++;
  }
  return { removed };
}

/** Bot ids among a list of critic ids. */
export async function getBotIds(criticIds: string[]): Promise<Set<string>> {
  if (criticIds.length === 0) return new Set();
  const admin = createAdminClient();
  const { data } = await admin.from("profiles").select("id").in("id", criticIds).eq("is_bot", true);
  return new Set((data ?? []).map((p) => p.id));
}
