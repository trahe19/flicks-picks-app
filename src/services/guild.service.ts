import { DEFAULT_MAX_STARTERS } from "@/utils/lineup";
import { logJoin } from "@/services/activity.service";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_SCORING_CONFIG } from "@/types/database";
import { USE_MOCK } from "@/lib/flags";
import type {
  Guild,
  GuildWithCritics,
  CreateGuildInput,
  UpdateGuildInput,
  GuildCritic,
  GuildRole,
} from "@/types";

const FREE_TIER_GUILD_LIMIT = 2;

// ── Mock helpers ─────────────────────────────────────────────────────────────

async function getMockGuilds(): Promise<Guild[]> {
  const data = await import("@/mocks/data/guilds.json");
  return data.default as Guild[];
}

async function getMockGuildCritics(): Promise<GuildCritic[]> {
  const data = await import("@/mocks/data/guild_critics.json");
  return data.default as GuildCritic[];
}

// ── Public API ────────────────────────────────────────────────────────────────

export async function getGuildById(id: string): Promise<Guild | null> {
  if (USE_MOCK) {
    const guilds = await getMockGuilds();
    return guilds.find((g) => g.id === id) ?? null;
  }
  const supabase = await createClient();
  const { data } = await supabase.from("guilds").select("*").eq("id", id).single();
  return data;
}

export async function getGuildWithCritics(id: string): Promise<GuildWithCritics | null> {
  if (USE_MOCK) {
    const [guilds, critics] = await Promise.all([getMockGuilds(), getMockGuildCritics()]);
    const guild = guilds.find((g) => g.id === id);
    if (!guild) return null;
    return { ...guild, critics: critics.filter((c) => c.guild_id === id) };
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("guilds")
    .select("*, guild_critics(*)")
    .eq("id", id)
    .single();
  if (!data) return null;
  const { guild_critics, ...guild } = data as typeof data & { guild_critics: GuildCritic[] };
  return { ...guild, critics: guild_critics ?? [] } as GuildWithCritics;
}

export async function getGuildsForCritic(criticId: string): Promise<Guild[]> {
  if (USE_MOCK) {
    const [guilds, critics] = await Promise.all([getMockGuilds(), getMockGuildCritics()]);
    const guildIds = critics.filter((c) => c.critic_id === criticId).map((c) => c.guild_id);
    return guilds.filter((g) => guildIds.includes(g.id));
  }
  const supabase = await createClient();
  const { data: memberships } = await supabase
    .from("guild_critics")
    .select("guild_id")
    .eq("critic_id", criticId);
  if (!memberships?.length) return [];
  const guildIds = memberships.map((m) => m.guild_id);
  const { data } = await supabase.from("guilds").select("*").in("id", guildIds);
  return data ?? [];
}

export async function getAllGuilds(): Promise<Guild[]> {
  if (USE_MOCK) return getMockGuilds();
  const supabase = await createClient();
  const { data } = await supabase.from("guilds").select("*").eq("is_active", true).order("created_at", { ascending: false });
  return data ?? [];
}

export async function createGuild(ownerId: string, input: CreateGuildInput): Promise<Guild | null> {
  if (USE_MOCK) {
    const guilds = await getMockGuilds();
    return guilds[0]; // return first mock for demo
  }

  const supabase = await createClient();

  // Enforce free tier guild limit
  const existing = await getGuildsForCritic(ownerId);
  const { data: profile } = await supabase.from("profiles").select("guild_limit").eq("id", ownerId).single();
  const limit = profile?.guild_limit ?? FREE_TIER_GUILD_LIMIT;
  // Practice simulations don't count toward the limit.
  if (existing.filter((g) => !g.is_simulation).length >= limit) {
    throw new Error(`Guild limit reached (max ${limit} guilds on free tier)`);
  }

  const inviteCode = generateInviteCode(input.name);
  const { data: guild, error: insertError } = await supabase
    .from("guilds")
    .insert({
      // Empty starting spots fill with the most anticipated movies unless a Premium commissioner turns it off.
      auto_fill: true,
      name: input.name,
      description: input.description ?? null,
      season_year: input.season_year,
      draft_format: input.draft_format,
      max_roster_size: input.max_roster_size,
      max_starters_per_month: DEFAULT_MAX_STARTERS,
      owner_id: ownerId,
      invite_code: inviteCode,
      is_active: true,
      scoring_config: { ...DEFAULT_SCORING_CONFIG, ...input.scoring_config },
    })
    .select()
    .single();

  if (insertError) throw new Error(insertError.message);

  // Add owner as guild_critic with owner role
  const { error: memberError } = await supabase.from("guild_critics").insert({
    guild_id: guild.id,
    critic_id: ownerId,
    role: "owner" as GuildRole,
  });
  if (memberError) throw new Error(memberError.message);

  return guild;
}

export async function updateGuild(id: string, input: UpdateGuildInput): Promise<Guild | null> {
  if (USE_MOCK) {
    const guilds = await getMockGuilds();
    return guilds.find((g) => g.id === id) ?? null;
  }
  const supabase = await createClient();
  const { name, description, draft_format, max_roster_size, is_active, scoring_config } = input;
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (name !== undefined) patch.name = name;
  if (description !== undefined) patch.description = description ?? null;
  if (draft_format !== undefined) patch.draft_format = draft_format;
  if (max_roster_size !== undefined) patch.max_roster_size = max_roster_size;
  if (is_active !== undefined) patch.is_active = is_active;
  if (scoring_config !== undefined) patch.scoring_config = scoring_config;
  const { data } = await supabase
    .from("guilds")
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .update(patch as any)
    .eq("id", id)
    .select()
    .single();
  return data;
}

export async function addCriticToGuild(
  guildId: string,
  criticId: string,
  role: GuildRole = "critic"
): Promise<boolean> {
  if (USE_MOCK) return true;
  const supabase = await createClient();
  const { error } = await supabase
    .from("guild_critics")
    .insert({ guild_id: guildId, critic_id: criticId, role });
  return !error;
}

export async function removeCriticFromGuild(guildId: string, criticId: string): Promise<boolean> {
  if (USE_MOCK) return true;
  const supabase = await createClient();
  const { error } = await supabase
    .from("guild_critics")
    .delete()
    .eq("guild_id", guildId)
    .eq("critic_id", criticId);
  return !error;
}

export async function deleteGuild(id: string): Promise<boolean> {
  if (USE_MOCK) return true;
  const supabase = await createClient();
  const { error } = await supabase.from("guilds").delete().eq("id", id);
  return !error;
}

export async function getGuildByInviteCode(code: string): Promise<Guild | null> {
  if (USE_MOCK) {
    const guilds = await getMockGuilds();
    return guilds.find((g) => g.invite_code === code) ?? null;
  }
  const supabase = await createClient();
  const { data } = await supabase.from("guilds").select("*").eq("invite_code", code).single();
  return data;
}

export async function joinGuildByInviteCode(
  userId: string,
  code: string
): Promise<{ guild: Guild } | { error: string }> {
  if (USE_MOCK) {
    const guilds = await getMockGuilds();
    const guild = guilds.find((g) => g.invite_code === code);
    if (!guild) return { error: "Invalid invite code" };
    return { guild };
  }

  // Validated server-side by the join_guild_by_code() SECURITY DEFINER function:
  // code must match an active guild, user not already a member, guild hasn't
  // drafted yet, and the user's guild limit (trigger) isn't exceeded.
  const supabase = await createClient();
  const { data: guildId, error } = await supabase.rpc("join_guild_by_code", { p_code: code });
  if (error || !guildId) {
    const msg = error?.message ?? "";
    if (/invalid invite code/i.test(msg)) return { error: "Invalid invite code. Check with the guild owner." };
    if (/already a member/i.test(msg)) return { error: "You're already a member of this guild." };
    if (/already drafted/i.test(msg)) return { error: "This guild has already drafted for the season." };
    if (/guild limit/i.test(msg)) return { error: "You've reached your guild limit (2 on the free plan)." };
    return { error: "Couldn't join the guild. Please try again." };
  }

  const guild = await getGuildById(guildId);
  if (!guild) return { error: "Joined, but couldn't load the guild. Refresh the page." };
  await logJoin(guildId, userId);
  return { guild };
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function generateInviteCode(name: string): string {
  const slug = name.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  const suffix = Math.floor(Math.random() * 9000 + 1000);
  return `${slug}-${suffix}`;
}
