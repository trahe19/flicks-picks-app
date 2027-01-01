"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK, MOCK_USER_ID } from "@/lib/flags";
import { updateGuildSchema, createDraftSchema } from "@/lib/schemas/guild.schema";
import {
  getGuildById,
  getGuildWithCritics,
  updateGuild,
  deleteGuild,
} from "@/services/guild.service";
import { createDraft, getDraftByGuild, runBotPicks } from "@/services/draft/draft.service";
import { createAdminClient } from "@/lib/supabase/admin";
import { logActivity } from "@/services/activity.service";
import { getTalentPool } from "@/services/draft/talent-pool.service";
import { draftRoundsFor } from "@/services/lineup.service";
import { DEFAULT_BENCH_SIZE } from "@/utils/lineup";
import { getDraftPool } from "@/services/movie.service";
import { guildNow } from "@/services/clock.service";
import { addBotsToGuild, removeBotsFromGuild } from "@/services/bot.service";
import type { UpdateGuildFormValues, CreateDraftFormValues } from "@/lib/schemas/guild.schema";

// ── Auth helper ───────────────────────────────────────────────────────────────

async function getCurrentUserId(): Promise<string | null> {
  if (USE_MOCK) return MOCK_USER_ID;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user?.id ?? null;
}

// ── Ownership guard — uses owner_id on the guild row (fast, no joins) ─────────

async function assertOwner(
  guildId: string,
  userId: string
): Promise<{ guild: NonNullable<Awaited<ReturnType<typeof getGuildById>>>; error?: never } | { error: string; guild?: never }> {
  const guild = await getGuildById(guildId);
  if (!guild) return { error: "Guild not found" };
  if (guild.owner_id !== userId) return { error: "Only the guild owner can perform this action" };
  return { guild };
}

// ── Actions ───────────────────────────────────────────────────────────────────

export async function updateGuildAction(
  guildId: string,
  values: UpdateGuildFormValues
): Promise<{ error?: string }> {
  const userId = await getCurrentUserId();
  if (!userId) return { error: "Not authenticated" };

  const parsed = updateGuildSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };

  const check = await assertOwner(guildId, userId);
  if (check.error) return { error: check.error };

  const result = await updateGuild(guildId, parsed.data);
  if (!result) return { error: "Failed to update guild" };
  // A draft that's scheduled but not started follows the new type.
  if (parsed.data.draft_format) {
    await createAdminClient().from("drafts").update({ format: parsed.data.draft_format }).eq("guild_id", guildId).eq("status", "pending");
  }

  revalidatePath(`/guilds/${guildId}`, "layout");
  return {};
}

export async function deleteGuildAction(guildId: string): Promise<{ error?: string }> {
  const userId = await getCurrentUserId();
  if (!userId) return { error: "Not authenticated" };

  const check = await assertOwner(guildId, userId);
  if (check.error) return { error: check.error };

  const ok = await deleteGuild(guildId);
  if (!ok) return { error: "Failed to delete guild" };

  revalidatePath("/guilds");
  redirect("/guilds");
}

export async function createDraftAction(
  guildId: string,
  values: CreateDraftFormValues
): Promise<{ error?: string; draftId?: string }> {
  const userId = await getCurrentUserId();
  if (!userId) return { error: "Not authenticated" };

  const parsed = createDraftSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };

  // Need critics list to build draft order, so use getGuildWithCritics here
  const guild = await getGuildWithCritics(guildId);
  if (!guild) return { error: "Guild not found" };
  if (guild.owner_id !== userId) return { error: "Only the guild owner can create a draft" };

  // The drafts table has UNIQUE (guild_id, season_year), so only one draft
  // can ever exist per guild per season. Guard all statuses explicitly so we
  // surface a clear message instead of a silent DB unique-constraint failure.
  const seasonYear = guild.season_year;
  const existing = await getDraftByGuild(guildId, seasonYear);
  if (existing) {
    if (existing.status === "pending")   return { error: "A draft is already scheduled for this season. Start or cancel it first." };
    if (existing.status === "active")    return { error: "A draft is already in progress for this season." };
    if (existing.status === "completed") return { error: "The draft for this season has already been completed." };
    if (existing.status === "cancelled") return { error: "A cancelled draft exists for this season. Contact an admin to reset it." };
    return { error: "A draft already exists for this season." };
  }

  // Build draft order — use guild.critics order, randomised if requested
  const criticIds = guild.critics.map((c) => c.critic_id);
  if (criticIds.length < 2) return { error: "You need at least 2 critics in the guild to draft. Share your invite code first." };
  let draftOrder = parsed.data.randomize_order
    ? [...criticIds].sort(() => Math.random() - 0.5)
    : criticIds;
  // Dynasty seasons after the first draft worst record first (anyone new joins at the end).
  if (guild.dynasty) {
    const { worstFirstOrder } = await import("@/services/dynasty.service");
    const prev = await worstFirstOrder(createAdminClient(), guildId, seasonYear - 1);
    if (prev.some((id) => criticIds.includes(id))) {
      draftOrder = [...prev.filter((id) => criticIds.includes(id)), ...criticIds.filter((id) => !prev.includes(id))];
    }
  }

  const movieRounds = draftRoundsFor(seasonYear, guild.bench_size ?? DEFAULT_BENCH_SIZE, await guildNow(guildId));
  if (movieRounds === 0) return { error: `The ${seasonYear} regular season is over. Start a new guild for the next season.` };
  const { draftTalentPicks } = await import("@/services/dynasty.service");
  const tp = await draftTalentPicks(createAdminClient(), { ...guild, id: guildId }, seasonYear);
  const rounds = movieRounds + tp.actor + tp.director;
  const draft = await createDraft({
    guild_id: guildId,
    season_year: seasonYear,
    format: guild.draft_format,
    draft_order: draftOrder,
    rounds,
    time_per_pick_seconds: parsed.data.time_per_pick_seconds,
    scheduled_at: parsed.data.scheduled_at,
  });

  if (!draft) return { error: "Failed to create draft" };
  await logActivity(guildId, userId, "draft_scheduled", "The commissioner scheduled the draft. Check Home for the date and time.");

  revalidatePath(`/guilds/${guildId}`);
  return { draftId: draft.id };
}

export async function startDraftAction(
  guildId: string,
  draftId: string
): Promise<{ error?: string }> {
  const userId = await getCurrentUserId();
  if (!userId) return { error: "Not authenticated" };
  const check = await assertOwner(guildId, userId);
  if (check.error) return { error: check.error };
  return startDraftNow(guildId, draftId);
}

/**
 * Called by any member's browser when the scheduled draft time arrives (the lobby
 * countdown hits zero). Starts the draft only if it's pending and actually due.
 */
export async function autoStartDraftAction(guildId: string, draftId: string): Promise<{ error?: string; started?: boolean }> {
  const userId = await getCurrentUserId();
  if (!userId) return { error: "Not authenticated" };
  const admin = createAdminClient();
  const [{ data: member }, { data: draft }] = await Promise.all([
    admin.from("guild_critics").select("critic_id").eq("guild_id", guildId).eq("critic_id", userId).maybeSingle(),
    admin.from("drafts").select("id, status, scheduled_at").eq("id", draftId).eq("guild_id", guildId).maybeSingle(),
  ]);
  if (!member || !draft) return { error: "Draft not found." };
  if (draft.status !== "pending") return { started: draft.status === "active" };
  if (!draft.scheduled_at || new Date(draft.scheduled_at).getTime() > Date.now() + 5_000) return { started: false };
  const res = await startDraftNow(guildId, draftId);
  return res.error ? res : { started: true };
}

/** Shared start logic: sync order with membership, size the rounds, check the pool, go live. */
async function startDraftNow(guildId: string, draftId: string): Promise<{ error?: string }> {
  const admin = createAdminClient();
  const guildRow = await getGuildById(guildId);
  if (!guildRow) return { error: "Guild not found." };
  const existingDraft = await getDraftByGuild(guildId, guildRow.season_year);
  if (!existingDraft || existingDraft.id !== draftId) return { error: "Draft not found." };
  if (existingDraft.status !== "pending") return { error: "This draft has already started." };

  // Critics who joined after the draft was scheduled go to the end; anyone who left is dropped.
  const { data: memberRows } = await admin.from("guild_critics").select("critic_id").eq("guild_id", guildId);
  const members = (memberRows ?? []).map((m) => m.critic_id);
  const syncedOrder = [
    ...existingDraft.draft_order.filter((id) => members.includes(id)),
    ...members.filter((id) => !existingDraft.draft_order.includes(id)),
  ];
  if (syncedOrder.length < 2) return { error: "You need at least 2 critics in the guild to draft." };
  // Roster size depends on how many months are left when the draft starts.
  const now = await guildNow(guildId, admin);
  const movieRounds = draftRoundsFor(guildRow.season_year, guildRow.bench_size ?? DEFAULT_BENCH_SIZE, now);
  if (movieRounds === 0) return { error: "This season's regular season is over." };
  const { draftTalentPicks, keptTalentKeys } = await import("@/services/dynasty.service");
  const tp = await draftTalentPicks(admin, { ...guildRow, id: guildId }, guildRow.season_year);
  const rounds = movieRounds + tp.actor + tp.director;

  const pool = await getDraftPool(draftId, guildRow.season_year, now);
  const picksNeeded = movieRounds * syncedOrder.length;
  if (pool.length < picksNeeded) {
    return {
      error: `Only ${pool.length} draftable movies are loaded but this draft needs ${picksNeeded}. The movie list refreshes nightly, or ask an admin to load it now.`,
    };
  }
  if (tp.actor + tp.director > 0) {
    const kept = guildRow.dynasty ? await keptTalentKeys(admin, guildId, guildRow.season_year) : new Set<string>();
    const talent = (await getTalentPool(guildRow.season_year, now)).filter((t) => !kept.has(t.id));
    const actors = talent.filter((t) => t.talent.role === "actor").length;
    const directors = talent.filter((t) => t.talent.role === "director").length;
    const needA = tp.actor * syncedOrder.length;
    const needD = tp.director * syncedOrder.length;
    if (actors < needA || directors < needD) {
      return {
        error: `Only ${actors} actors and ${directors} directors are loaded, but this draft needs ${needA} and ${needD}. Ask an admin to load the movie catalog, or lower the talent picks in Settings.`,
      };
    }
  }

  const { data: started, error } = await admin
    .from("drafts")
    .update({ draft_order: syncedOrder, rounds, status: "active", started_at: new Date().toISOString() })
    .eq("id", draftId)
    .eq("status", "pending")
    .select("id, season_year")
    .maybeSingle();
  if (error || !started) return { error: "Couldn't start the draft. It may already be running." };
  await admin.from("guilds").update({ max_roster_size: movieRounds }).eq("id", guildId); // movie spots (talent is separate)
  await logActivity(guildId, null, "draft_started", "The draft is live!");
  await runBotPicks(draftId, started.season_year); // if a bot has the first pick(s)

  revalidatePath(`/guilds/${guildId}`);
  revalidatePath(`/guilds/${guildId}/draft`);
  return {};
}

// ── Draft lobby (owner) ───────────────────────────────────────────────────────

async function ownerPendingDraft(guildId: string, draftId: string) {
  const userId = await getCurrentUserId();
  if (!userId) return { error: "Not authenticated" as const };
  const check = await assertOwner(guildId, userId);
  if (check.error) return { error: check.error };
  const { data: draft } = await createAdminClient()
    .from("drafts")
    .select("id, status, draft_order")
    .eq("id", draftId)
    .eq("guild_id", guildId)
    .maybeSingle();
  if (!draft) return { error: "Draft not found." };
  if (draft.status !== "pending") return { error: "The draft has already started." };
  return { draft };
}

export async function rescheduleDraftAction(guildId: string, draftId: string, scheduledAt: string): Promise<{ error?: string }> {
  const res = await ownerPendingDraft(guildId, draftId);
  if ("error" in res && res.error) return { error: res.error };
  const when = new Date(scheduledAt);
  if (isNaN(when.getTime())) return { error: "Pick a valid date and time." };
  if (when.getTime() < Date.now() - 60_000) return { error: "Pick a time in the future." };
  await createAdminClient().from("drafts").update({ scheduled_at: when.toISOString() }).eq("id", draftId);
  await logActivity(guildId, null, "draft_scheduled", "The commissioner moved the draft to a new time.");
  revalidatePath(`/guilds/${guildId}`);
  revalidatePath(`/guilds/${guildId}/draft`);
  return {};
}

export async function updateDraftSettingsAction(
  guildId: string,
  draftId: string,
  settings: { time_per_pick_seconds?: number; draft_order?: string[]; randomize?: boolean }
): Promise<{ error?: string }> {
  const res = await ownerPendingDraft(guildId, draftId);
  if ("error" in res && res.error) return { error: res.error };
  const draft = res.draft!;
  const patch: { time_per_pick_seconds?: number; draft_order?: string[] } = {};
  if (settings.time_per_pick_seconds !== undefined) {
    const t = Math.round(settings.time_per_pick_seconds);
    if (t < 30 || t > 300) return { error: "Pick time must be 30–300 seconds." };
    patch.time_per_pick_seconds = t;
  }
  if (settings.randomize) {
    patch.draft_order = [...draft.draft_order].sort(() => Math.random() - 0.5);
  } else if (settings.draft_order) {
    const same =
      settings.draft_order.length === draft.draft_order.length &&
      settings.draft_order.every((id) => draft.draft_order.includes(id));
    if (!same) return { error: "The order must include every critic exactly once." };
    patch.draft_order = settings.draft_order;
  }
  await createAdminClient().from("drafts").update(patch).eq("id", draftId);
  revalidatePath(`/guilds/${guildId}/draft`);
  revalidatePath(`/guilds/${guildId}`);
  return {};
}

// ── Practice bots ─────────────────────────────────────────────────────────────

export async function addBotsAction(guildId: string, count: number): Promise<{ error?: string; added?: number }> {
  const userId = await getCurrentUserId();
  if (!userId) return { error: "Not authenticated" };
  const check = await assertOwner(guildId, userId);
  if (check.error) return { error: check.error };
  const n = Math.max(1, Math.min(11, Math.floor(count)));
  const res = await addBotsToGuild(guildId, n);
  revalidatePath(`/guilds/${guildId}`);
  return res.error ? { error: res.error, added: res.added } : { added: res.added };
}

export async function removeBotsAction(guildId: string): Promise<{ error?: string; removed?: number }> {
  const userId = await getCurrentUserId();
  if (!userId) return { error: "Not authenticated" };
  const check = await assertOwner(guildId, userId);
  if (check.error) return { error: check.error };
  const res = await removeBotsFromGuild(guildId);
  revalidatePath(`/guilds/${guildId}`);
  return res.error ? { error: res.error } : { removed: res.removed };
}

/** Commissioner: open the next season (same members; dynasty guilds keep their talent). */
export async function startNextSeasonAction(guildId: string): Promise<{ error?: string; season?: number }> {
  const userId = await getCurrentUserId();
  if (!userId) return { error: "Not authenticated" };
  try {
    const { startNextSeason } = await import("@/services/dynasty.service");
    const r = await startNextSeason(guildId, userId);
    revalidatePath(`/guilds/${guildId}`, "layout");
    return { season: r.season };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't start the next season." };
  }
}

/** The commissioner picks the guild's emblem (shown on its ticket and header). */
export async function setEmblemAction(guildId: string, emblem: string): Promise<{ error?: string }> {
  const userId = await getCurrentUserId();
  if (!userId) return { error: "Not authenticated" };
  const check = await assertOwner(guildId, userId);
  if (check.error) return { error: check.error };
  const { GUILD_EMBLEMS } = await import("@/components/brand/GuildEmblem");
  if (!GUILD_EMBLEMS[emblem]) return { error: "Pick one of the emblems." };
  const { error } = await createAdminClient().from("guilds").update({ emblem } as never).eq("id", guildId);
  if (error) return { error: /emblem/.test(error.message) ? "Emblems aren't switched on yet. Try again after the next update." : error.message };
  revalidatePath(`/guilds/${guildId}`, "layout");
  revalidatePath("/dashboard");
  return {};
}
