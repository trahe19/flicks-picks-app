import { createAdminClient } from "@/lib/supabase/admin";
import { logJoin } from "@/services/activity.service";
import { createClient } from "@/lib/supabase/server";
import type { Invitation, SendInvitationInput } from "@/types";
import { randomUUID } from "crypto";

import { USE_MOCK } from "@/lib/flags";
const INVITE_EXPIRY_DAYS = 14;

// ── Mock helpers ─────────────────────────────────────────────────────────────

async function getMockInvitations(): Promise<Invitation[]> {
  const data = await import("@/mocks/data/invitations.json");
  return data.default as Invitation[];
}

// ── Public API ────────────────────────────────────────────────────────────────

export async function createInvitation(
  invitedBy: string,
  input: SendInvitationInput
): Promise<Invitation | null> {
  if (USE_MOCK) {
    const invitations = await getMockInvitations();
    return invitations[0];
  }

  const supabase = await createClient();
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + INVITE_EXPIRY_DAYS);

  const { data } = await supabase
    .from("invitations")
    .insert({
      guild_id: input.guild_id,
      invited_email: input.invited_email.toLowerCase().trim(),
      invited_by: invitedBy,
      invited_name: input.invited_name?.trim() ?? null,
      token: randomUUID(),
      status: "pending",
      expires_at: expiresAt.toISOString(),
    })
    .select()
    .single();

  return data;
}

export async function getInvitationByToken(token: string): Promise<Invitation | null> {
  if (USE_MOCK) {
    const invitations = await getMockInvitations();
    return invitations.find((i) => i.token === token) ?? null;
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("invitations")
    .select("*")
    .eq("token", token)
    .eq("status", "pending")
    .gt("expires_at", new Date().toISOString())
    .single();
  return data;
}

export async function acceptInvitation(token: string, criticId: string): Promise<boolean> {
  if (USE_MOCK) return true;

  const invitation = await getInvitationByToken(token);
  if (!invitation) return false;

  const supabase = await createClient();
  // Same rule as invite codes: no joining once the draft has started (you'd have no team).
  const { data: started } = await createAdminClient()
    .from("drafts")
    .select("id")
    .eq("guild_id", invitation.guild_id)
    .in("status", ["active", "completed"])
    .limit(1);
  if (started?.length) return false;
  const { error: updateError } = await supabase
    .from("invitations")
    .update({ status: "accepted" })
    .eq("token", token);

  if (updateError) return false;

  const { error: joinError } = await supabase.from("guild_critics").insert({
    guild_id: invitation.guild_id,
    critic_id: criticId,
    role: "critic",
  });

  if (!joinError) await logJoin(invitation.guild_id, criticId);
  return !joinError;
}

export async function getInvitationsForGuild(guildId: string): Promise<Invitation[]> {
  if (USE_MOCK) {
    const invitations = await getMockInvitations();
    return invitations.filter((i) => i.guild_id === guildId);
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("invitations")
    .select("*")
    .eq("guild_id", guildId)
    .order("created_at", { ascending: false });
  return data ?? [];
}
