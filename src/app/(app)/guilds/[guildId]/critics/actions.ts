"use server";

import { userSearchFilter } from "@/utils/user-search";

import { inviteCriticSchema } from "@/lib/schemas/invitation.schema";
import { createInvitation } from "@/services/invitation.service";
import { getGuildById } from "@/services/guild.service";
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK, MOCK_USER_ID } from "@/lib/flags";
import { sendEmail } from "@/lib/email";
import { buildInviteEmail } from "@/lib/email/invite-template";
import type { ProfileRow } from "@/types/database";

// ── Types ─────────────────────────────────────────────────────────────────────

export type InviteResult =
  | { success: true; emailSent: boolean; inviteUrl?: string }
  | { success: false; error: string };

type ProfileSearchResult = Pick<ProfileRow, "id" | "display_name" | "avatar_url">;

// ── CAPTCHA ───────────────────────────────────────────────────────────────────

async function verifyCaptcha(token: string): Promise<boolean> {
  if (USE_MOCK) return true;

  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    console.warn("[captcha] TURNSTILE_SECRET_KEY not set — skipping verification");
    return true;
  }

  const body = new URLSearchParams({ secret, response: token });
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body,
    cache: "no-store",
  });

  if (!res.ok) return false;
  const data = (await res.json()) as { success: boolean };
  return !!data.success;
}

// ── Profile search (called from client during name type-ahead) ────────────────

export async function searchCriticsAction(
  query: string,
  guildId: string
): Promise<ProfileSearchResult[]> {
  if (!query || query.trim().length < 2) return [];

  if (USE_MOCK) {
    const [{ default: profiles }, { default: guildCritics }] = await Promise.all([
      import("@/mocks/data/profiles.json"),
      import("@/mocks/data/guild_critics.json"),
    ]);

    const memberIds = new Set(
      (guildCritics as Array<{ guild_id: string; critic_id: string }>)
        .filter((gc) => gc.guild_id === guildId)
        .map((gc) => gc.critic_id)
    );

    const q = query.trim().toLowerCase();
    return (profiles as ProfileSearchResult[])
      .filter((p) => !memberIds.has(p.id) && p.display_name.toLowerCase().includes(q))
      .slice(0, 8);
  }

  const supabase = await createClient();

  const { data: members } = await supabase
    .from("guild_critics")
    .select("critic_id")
    .eq("guild_id", guildId);

  const memberIds = new Set((members ?? []).map((m) => m.critic_id));

  const filter = userSearchFilter(query);
  if (!filter) return [];
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, display_name, avatar_url")
    .or(filter)
    .limit(12);

  return (profiles ?? [])
    .filter((p) => !memberIds.has(p.id))
    .slice(0, 8) as ProfileSearchResult[];
}

// ── Invite action ─────────────────────────────────────────────────────────────

export async function inviteCriticAction(raw: unknown): Promise<InviteResult> {
  // Validate
  const parsed = inviteCriticSchema.safeParse(raw);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Invalid form data";
    return { success: false, error: message };
  }

  const { guild_id, invited_email, invited_name, captcha_token } = parsed.data;

  // CAPTCHA
  const captchaOk = await verifyCaptcha(captcha_token);
  if (!captchaOk) {
    return { success: false, error: "CAPTCHA verification failed. Please try again." };
  }

  // Auth
  let invitedBy: string;
  if (USE_MOCK) {
    invitedBy = MOCK_USER_ID;
  } else {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return { success: false, error: "You must be logged in to send invitations." };
    }
    invitedBy = user.id;
  }

  // Fetch guild for email content
  const guild = await getGuildById(guild_id);
  if (!guild) {
    return { success: false, error: "Guild not found." };
  }

  // Create invitation row
  const invitation = await createInvitation(invitedBy, {
    guild_id,
    invited_email: invited_email.toLowerCase().trim(),
    invited_name: invited_name?.trim(),
  });

  if (!invitation) {
    return { success: false, error: "Failed to create invitation. Please try again." };
  }

  // Send email (non-blocking — invitation row is already committed)
  let emailSent = false;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://flickspicks.com";
  const inviteUrl = `${appUrl}/invite/${invitation.token}`;
  if (!USE_MOCK) {

    const { ok, error: emailError } = await sendEmail({
      to: invited_email,
      subject: `You've been invited to join ${guild.name} on Flicks Picks`,
      html: buildInviteEmail({
        guildName: guild.name,
        invitedName: invited_name,
        inviteUrl,
      }),
    });

    emailSent = ok;
    if (!ok) {
      // Invitation created — don't surface email failure to the user,
      // but log it so ops can diagnose and resend manually if needed.
      console.error("[invite] Email failed for token", invitation.token, "—", emailError);
    }
  } else {
    console.log(
      "[mock] Invite email would be sent to",
      invited_email,
      "for guild",
      guild.name,
      "token",
      invitation.token
    );
  }

  return { success: true, emailSent, inviteUrl };
}
