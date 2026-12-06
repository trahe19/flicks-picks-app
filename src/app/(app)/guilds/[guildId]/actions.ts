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
import { createDraft, startDraft, getDraftByGuild } from "@/services/draft/draft.service";
import { currentSeasonYear } from "@/utils/season";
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
  const seasonYear = currentSeasonYear();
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
  const draftOrder = parsed.data.randomize_order
    ? [...criticIds].sort(() => Math.random() - 0.5)
    : criticIds;

  const draft = await createDraft({
    guild_id: guildId,
    season_year: seasonYear,
    format: guild.draft_format,
    draft_order: draftOrder,
    rounds: parsed.data.rounds,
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

  const result = await startDraft(draftId);
  if (!result) return { error: "Failed to start draft. It may already be active or completed." };

  revalidatePath(`/guilds/${guildId}`);
  revalidatePath(`/guilds/${guildId}/draft`);
  return {};
}
