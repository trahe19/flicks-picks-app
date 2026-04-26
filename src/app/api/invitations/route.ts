import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createInvitation } from "@/services/invitation.service";
import { z } from "zod";

const schema = z.object({
  guild_id: z.string().min(1),
  invited_email: z.string().email(),
});

export async function POST(request: Request) {
  const isMock = process.env.NEXT_PUBLIC_USE_MOCK_DATA === "true";

  let invitedBy = "mock-user-1";
  if (!isMock) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    invitedBy = user.id;
  }

  const body = await request.json();
  const result = schema.safeParse(body);
  if (!result.success) {
    return NextResponse.json({ error: result.error.flatten() }, { status: 422 });
  }

  const invitation = await createInvitation(invitedBy, result.data);

  if (invitation && !isMock) {
    // Send email via Resend (only when live data mode and key is configured)
    const resendKey = process.env.RESEND_API_KEY;
    if (resendKey && resendKey !== "REPLACE_WITH_RESEND_API_KEY") {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
      const inviteUrl = `${appUrl}/invite/${invitation.token}`;

      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.RESEND_FROM_EMAIL ?? "noreply@flickspicks.com",
          to: invitation.invited_email,
          subject: "You've been invited to a Flicks Picks guild!",
          html: `
            <h2>You've been invited to join a guild on Flicks Picks!</h2>
            <p>Click the link below to accept your invitation:</p>
            <a href="${inviteUrl}">${inviteUrl}</a>
            <p>This invitation expires in 14 days.</p>
          `,
        }),
      });
    }
  }

  return NextResponse.json(invitation, { status: 201 });
}
