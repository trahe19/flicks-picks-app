import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EditGuildDialog } from "@/components/guild/EditGuildDialog";
import { DeleteGuildDialog } from "@/components/guild/DeleteGuildDialog";
import { InviteSection } from "@/components/guild/InviteSection";
import { ShareInvite } from "@/components/guild/ShareInvite";
import { getGuildById } from "@/services/guild.service";
import { getInvitationsForGuild } from "@/services/invitation.service";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Guild Settings" };

interface Props {
  params: Promise<{ guildId: string }>;
}

export default async function GuildSettingsPage({ params }: Props) {
  const { guildId } = await params;
  const guild = await getGuildById(guildId);
  if (!guild) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.id !== guild.owner_id) redirect(`/guilds/${guildId}`);
  const invitations = await getInvitationsForGuild(guildId);

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Settings" description="Only you, the guild owner, can see this page." />

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="text-sm">Guild details</CardTitle>
          <EditGuildDialog guild={guild} />
        </CardHeader>
        <CardContent className="space-y-1 text-sm">
          <p className="font-medium">{guild.name}</p>
          {guild.description && <p className="text-muted-foreground">{guild.description}</p>}
          <p className="text-muted-foreground">
            Season {guild.season_year} · {guild.draft_format} draft
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Invite link</CardTitle>
        </CardHeader>
        <CardContent>
          <ShareInvite inviteCode={guild.invite_code} />
        </CardContent>
      </Card>

      <InviteSection guildId={guildId} initialInvitations={invitations} />

      <Card className="border-destructive/30">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm text-destructive">Delete guild</CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-between gap-4 text-sm text-muted-foreground">
          <p>Permanently removes the guild, its draft, rosters and matchups for everyone.</p>
          <DeleteGuildDialog guildId={guildId} guildName={guild.name} />
        </CardContent>
      </Card>
    </div>
  );
}
