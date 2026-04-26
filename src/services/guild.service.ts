import { createClient } from "@/lib/supabase/server";
import { DEFAULT_SCORING_CONFIG } from "@/types/database";
import type {
  Guild,
  GuildWithCritics,
  CreateGuildInput,
  UpdateGuildInput,
  GuildCritic,
  GuildRole,
} from "@/types";

const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK_DATA === "true";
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
  return data as GuildWithCritics | null;
}

export async function getGuildsForCritic(criticId: string): Promise<Guild[]> {
  if (USE_MOCK) {
    const [guilds, critics] = await Promise.all([getMockGuilds(), getMockGuildCritics()]);
    const guildIds = critics.filter((c) => c.critic_id === criticId).map((c) => c.guild_id);
    return guilds.filter((g) => guildIds.includes(g.id));
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("guild_critics")
    .select("guild_id, guilds(*)")
    .eq("critic_id", criticId);
  return (data ?? []).map((row: { guilds: Guild }) => row.guilds).filter(Boolean);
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
  const supabaseClient = await createClient();
  const { data: profile } = await supabaseClient.from("profiles").select("guild_limit").eq("id", ownerId).single();
  const limit = profile?.guild_limit ?? FREE_TIER_GUILD_LIMIT;
  if (existing.length >= limit) {
    throw new Error(`Guild limit reached (max ${limit} guilds on free tier)`);
  }

  const inviteCode = generateInviteCode(input.name);
  const { data: guild } = await supabase
    .from("guilds")
    .insert({
      ...input,
      owner_id: ownerId,
      invite_code: inviteCode,
      is_active: true,
      scoring_config: { ...DEFAULT_SCORING_CONFIG, ...input.scoring_config },
    })
    .select()
    .single();

  if (guild) {
    // Add owner as guild_critic with owner role
    await supabase.from("guild_critics").insert({
      guild_id: guild.id,
      critic_id: ownerId,
      role: "owner" as GuildRole,
    });
  }

  return guild;
}

export async function updateGuild(id: string, input: UpdateGuildInput): Promise<Guild | null> {
  if (USE_MOCK) {
    const guilds = await getMockGuilds();
    return guilds.find((g) => g.id === id) ?? null;
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("guilds")
    .update({ ...input, updated_at: new Date().toISOString() })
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

export async function getGuildByInviteCode(code: string): Promise<Guild | null> {
  if (USE_MOCK) {
    const guilds = await getMockGuilds();
    return guilds.find((g) => g.invite_code === code) ?? null;
  }
  const supabase = await createClient();
  const { data } = await supabase.from("guilds").select("*").eq("invite_code", code).single();
  return data;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function generateInviteCode(name: string): string {
  const slug = name.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  const suffix = Math.floor(Math.random() * 9000 + 1000);
  return `${slug}-${suffix}`;
}
