import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Calendar, Film, Trophy, Users } from "lucide-react";
import { ShareInvite } from "@/components/guild/ShareInvite";
import { NextStepCard } from "@/components/guild/NextStepCard";
import { PracticeBotsCard } from "@/components/guild/PracticeBotsCard";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionLabel } from "@/components/layout/SectionLabel";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { InviteSection } from "@/components/guild/InviteSection";
import { EditGuildDialog } from "@/components/guild/EditGuildDialog";
import { CreateDraftDialog } from "@/components/guild/CreateDraftDialog";
import { StartDraftButton } from "@/components/guild/StartDraftButton";
import { DeleteGuildDialog } from "@/components/guild/DeleteGuildDialog";
import { StandingsTable } from "@/components/matchup/StandingsTable";
import { getGuildWithCritics } from "@/services/guild.service";
import { getDraftByGuild } from "@/services/draft/draft.service";
import { getSeasonStandings } from "@/services/matchup.service";
import { getInvitationsForGuild } from "@/services/invitation.service";
import { getProfilesByIds } from "@/services/auth.service";
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK, MOCK_USER_ID } from "@/lib/flags";
import { currentSeasonYear } from "@/utils/season";

interface Props {
  params: Promise<{ guildId: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { guildId } = await params;
  const guild = await getGuildWithCritics(guildId);
  return { title: guild?.name ?? "Guild" };
}

export default async function GuildPage({ params }: Props) {
  const { guildId } = await params;
  const seasonYear = currentSeasonYear();

  // Resolve current user
  let currentUserId: string | null = null;
  if (USE_MOCK) {
    currentUserId = MOCK_USER_ID;
  } else {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    currentUserId = user?.id ?? null;
  }

  const [guild, draft, standings, invitations] = await Promise.all([
    getGuildWithCritics(guildId),
    getDraftByGuild(guildId, seasonYear),
    getSeasonStandings(guildId, seasonYear),
    getInvitationsForGuild(guildId),
  ]);

  if (!guild) notFound();

  const criticProfiles = await getProfilesByIds(guild.critics.map((c) => c.critic_id));
  const profileMap = Object.fromEntries(criticProfiles.map((p) => [p.id, p]));

  const isOwner = guild.critics.some(
    (c) => c.critic_id === currentUserId && c.role === "owner"
  );
  const botCount = criticProfiles.filter((p) => p.is_bot).length;
  const draftStarted = draft?.status === "active" || draft?.status === "completed";

  return (
    <div className="space-y-8">
      <PageHeader
        title={guild.name}
        description={guild.description ?? `Season ${guild.season_year}`}
        actions={
          <div className="flex items-center gap-2">
            {/* Draft navigation / creation */}
            {draft && draft.status === "active" && (
              <Button asChild size="sm">
                <Link href={`/guilds/${guildId}/draft`}>
                  <Film className="size-4 mr-1.5" />
                  Join Draft
                </Link>
              </Button>
            )}
            {draft && draft.status === "pending" && (
              <Button asChild size="sm" variant="outline">
                <Link href={`/guilds/${guildId}/draft`}>
                  <Film className="size-4 mr-1.5" />
                  View Draft
                </Link>
              </Button>
            )}
            {draft && draft.status === "completed" && (
              <Button asChild size="sm" variant="outline">
                <Link href={`/guilds/${guildId}/draft`}>
                  <Film className="size-4 mr-1.5" />
                  Draft Results
                </Link>
              </Button>
            )}
            {/* Owner-only: create draft when none exists */}
            {!draft && isOwner && (
              <CreateDraftDialog guildId={guildId} />
            )}
            {/* Owner-only: start a pending draft */}
            {draft && draft.status === "pending" && isOwner && (
              <StartDraftButton guildId={guildId} draftId={draft.id} />
            )}
            {/* Owner-only: edit + delete guild */}
            {isOwner && <EditGuildDialog guild={guild} />}
            {isOwner && <DeleteGuildDialog guildId={guildId} guildName={guild.name} />}
          </div>
        }
      />

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left: standings */}
        <div className="lg:col-span-2 space-y-6">
          <NextStepCard
            guildId={guildId}
            isOwner={isOwner}
            criticCount={guild.critics.length}
            inviteCode={guild.invite_code}
            draft={draft}
            currentUserId={currentUserId}
          />
          <div>
            <SectionLabel>Season Standings</SectionLabel>
            <StandingsTable standings={standings} />
          </div>
        </div>

        {/* Right: guild info + invite */}
        <div className="space-y-4">
          {/* Info card */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Guild Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground flex items-center gap-1.5"><Calendar className="size-3.5" />Season</span>
                <span>{guild.season_year}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground flex items-center gap-1.5"><Trophy className="size-3.5" />Format</span>
                <span className="capitalize">{guild.draft_format} draft</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground flex items-center gap-1.5"><Film className="size-3.5" />Roster size</span>
                <span>{guild.max_roster_size} movies</span>
              </div>
              <div className="space-y-2 pt-1">
                <span className="text-muted-foreground">Invite friends</span>
                <ShareInvite inviteCode={guild.invite_code} />
              </div>
            </CardContent>
          </Card>

          {/* Critics */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm flex items-center gap-1.5">
                <Users className="size-4" />Critics ({guild.critics.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {guild.critics.map((c) => {
                const profile = profileMap[c.critic_id];
                const name = profile?.display_name ?? "Critic";
                const initials = name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
                return (
                  <div key={c.critic_id} className="flex items-center gap-2">
                    <Avatar className="size-7">
                      <AvatarFallback className="text-xs">{initials}</AvatarFallback>
                    </Avatar>
                    <span className="text-sm flex-1">{name}</span>
                    {profile?.is_bot && (
                      <Badge variant="outline" className="text-[10px] px-1.5 py-0">Bot</Badge>
                    )}
                    <Badge variant={c.role === "owner" ? "gold" : "secondary"} className="text-xs capitalize">
                      {c.role}
                    </Badge>
                  </div>
                );
              })}
              <Button asChild variant="ghost" size="sm" className="w-full mt-1 text-muted-foreground hover:text-foreground">
                <Link href={`/guilds/${guildId}/critics`}>
                  <Users className="size-3.5 mr-1.5" />View All Critics
                </Link>
              </Button>
            </CardContent>
          </Card>

          {/* Practice bots (owner, before the draft starts) */}
          {isOwner && !draftStarted && (
            <PracticeBotsCard guildId={guildId} botCount={botCount} criticCount={guild.critics.length} />
          )}

          {/* Invite */}
          {isOwner && (
            <InviteSection guildId={guildId} initialInvitations={invitations} />
          )}
        </div>
      </div>
    </div>
  );
}
