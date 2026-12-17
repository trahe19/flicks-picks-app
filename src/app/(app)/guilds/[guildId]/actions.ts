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
import { createDraft, startDraft, getDraftByGuild, runBotPicks } from "@/services/draft/draft.service";
import { createAdminClient } from "@/lib/supabase/admin";
import { draftRoundsFor } from "@/services/lineup.service";
import { DEFAULT_BENCH_SIZE } from "@/utils/lineup";
import { getDraftPool } from "@/services/movie.service";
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

  revalidatePath(`/guilds/${guildId}`);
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
  const draftOrder = parsed.data.randomize_order
    ? [...criticIds].sort(() => Math.random() - 0.5)
    : criticIds;

  const rounds = draftRoundsFor(seasonYear, guild.bench_size ?? DEFAULT_BENCH_SIZE);
  if (rounds === 0) return { error: `The ${seasonYear} regular season is over. Start a new guild for the next season.` };
  const draft = await createDraft({
    guild_id: guildId,
    season_year: seasonYear,
    format: guild.draft_format,
    draft_order: draftOrder,
    rounds,
    time_per_pick_seconds: parsed.data.time_per_pick_seconds,
  });

  if (!draft) return { error: "Failed to create draft" };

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

  // Make sure the pool can cover every pick before going live
  const existingDraft = await getDraftByGuild(guildId, check.guild!.season_year);
  if (!existingDraft || existingDraft.id !== draftId) return { error: "Draft not found." };

  // Sync the order with current membership: critics who joined after the draft
  // was scheduled are added at the end; anyone who left is dropped.
  const members = (await getGuildWithCritics(guildId))?.critics.map((c) => c.critic_id) ?? [];
  const syncedOrder = [
    ...existingDraft.draft_order.filter((id) => members.includes(id)),
    ...members.filter((id) => !existingDraft.draft_order.includes(id)),
  ];
  if (syncedOrder.length < 2) return { error: "You need at least 2 critics in the guild to draft." };
  // Roster size depends on how many months are left when the draft starts.
  const guildRow = await getGuildById(guildId);
  const rounds = draftRoundsFor(check.guild!.season_year, guildRow?.bench_size ?? DEFAULT_BENCH_SIZE);
  if (rounds === 0) return { error: "This season's regular season is over." };
  let draft = existingDraft;
  if (syncedOrder.join() !== existingDraft.draft_order.join() || rounds !== existingDraft.rounds) {
    const supabase = await createClient();
    const { data: updated, error: orderErr } = await supabase
      .from("drafts")
      .update({ draft_order: syncedOrder, rounds })
      .eq("id", draftId)
      .select()
      .single();
    if (orderErr || !updated) return { error: "Couldn't update the draft order. Try again." };
    draft = updated;
  }
  const pool = await getDraftPool(draftId, draft.season_year);
  const picksNeeded = draft.rounds * draft.draft_order.length;
  if (pool.length < picksNeeded) {
    return {
      error: `Only ${pool.length} draftable movies are loaded but this draft needs ${picksNeeded}. The movie list refreshes nightly — or ask an admin to load it now.`,
    };
  }

  await createAdminClient().from("guilds").update({ max_roster_size: rounds }).eq("id", guildId);
  const result = await startDraft(draftId);
  if (!result) return { error: "Failed to start draft. It may already be active or completed." };
  await runBotPicks(draftId, result.season_year); // if a bot has the first pick(s)

  revalidatePath(`/guilds/${guildId}`);
  revalidatePath(`/guilds/${guildId}/draft`);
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
