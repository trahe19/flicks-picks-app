import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle, XCircle, AlertCircle, Film } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getInvitationByToken, acceptInvitation } from "@/services/invitation.service";
import { getGuildById } from "@/services/guild.service";
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK } from "@/lib/flags";

interface Props {
  params: Promise<{ token: string }>;
}

export const metadata: Metadata = { title: "Accept Invitation — Flicks Picks" };

// ── Shared status card ────────────────────────────────────────────────────────

function StatusCard({
  icon: Icon,
  iconClass,
  title,
  body,
  actions,
}: {
  icon: React.ElementType;
  iconClass: string;
  title: string;
  body: string | React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border bg-card p-8 text-center space-y-5 shadow-sm">
      <div className="flex flex-col items-center gap-4">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Film className="size-4" />
          <span className="text-xs font-semibold tracking-widest uppercase">Flicks Picks</span>
        </div>
        <div className={`size-12 rounded-full flex items-center justify-center ${iconClass}`}>
          <Icon className="size-6" />
        </div>
      </div>
      <div className="space-y-2">
        <h1 className="text-lg font-semibold">{title}</h1>
        <p className="text-sm text-muted-foreground leading-relaxed">{body}</p>
      </div>
      {actions && <div className="flex flex-col gap-2">{actions}</div>}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default async function InviteTokenPage({ params }: Props) {
  const { token } = await params;

  // 1. Validate token
  const invitation = await getInvitationByToken(token);

  if (!invitation) {
    return (
      <StatusCard
        icon={XCircle}
        iconClass="bg-destructive/10 text-destructive"
        title="Invitation not found"
        body="This invite link is invalid, already used, or has expired. Ask the guild owner to send a new invitation."
        actions={
          <Button asChild variant="outline" className="w-full">
            <Link href="/dashboard">Go to Dashboard</Link>
          </Button>
        }
      />
    );
  }

  // 2. Auth check
  let userId: string | null = null;
  let userEmail: string | null = null;

  if (USE_MOCK) {
    userId = "mock-user-1";
    userEmail = invitation.invited_email;
  } else {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      redirect(`/login?next=/invite/${encodeURIComponent(token)}`);
    }

    userId = user.id;
    userEmail = user.email?.toLowerCase() ?? null;
  }

  // 3. Email match guard
  if (userEmail && invitation.invited_email.toLowerCase() !== userEmail) {
    return (
      <StatusCard
        icon={AlertCircle}
        iconClass="bg-amber-500/10 text-amber-500"
        title="Wrong account"
        body={
          <>
            This invitation was sent to{" "}
            <strong className="text-foreground">{invitation.invited_email}</strong>.
            You&apos;re logged in with a different email. Please switch to the correct account.
          </>
        }
        actions={
          <>
            <Button asChild className="w-full">
              <Link href={`/login?next=/invite/${encodeURIComponent(token)}`}>
                Switch Account
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full">
              <Link href="/dashboard">Go to Dashboard</Link>
            </Button>
          </>
        }
      />
    );
  }

  // 4. Accept invitation
  const accepted = await acceptInvitation(token, userId!);

  if (!accepted) {
    return (
      <StatusCard
        icon={XCircle}
        iconClass="bg-destructive/10 text-destructive"
        title="Could not accept invitation"
        body="You may already be a member of this guild, or something went wrong on our end. Check your guilds page."
        actions={
          <Button asChild variant="outline" className="w-full">
            <Link href="/dashboard">Go to my guilds</Link>
          </Button>
        }
      />
    );
  }

  // 5. Success — show confirmation then redirect
  const guild = await getGuildById(invitation.guild_id);
  const criticsUrl = `/guilds/${invitation.guild_id}/critics`;

  return (
    <>
      {/* meta-refresh fires after 3 s for users without JS */}
      <meta httpEquiv="refresh" content={`3;url=${criticsUrl}`} />

      <StatusCard
        icon={CheckCircle}
        iconClass="bg-green-500/10 text-green-500"
        title="Welcome to the guild!"
        body={
          guild ? (
            <>
              You&apos;ve joined <strong className="text-foreground">{guild.name}</strong>.
              You&apos;ll be redirected shortly.
            </>
          ) : (
            "Invitation accepted. You'll be redirected shortly."
          )
        }
        actions={
          <Button asChild className="w-full">
            <Link href={criticsUrl}>Go to Guild →</Link>
          </Button>
        }
      />
    </>
  );
}
