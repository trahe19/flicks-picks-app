import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Calendar, Film, Trophy, Users, Copy } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { InviteForm } from "@/components/guild/InviteForm";
import { StandingsTable } from "@/components/matchup/StandingsTable";
import { getGuildWithCritics } from "@/services/guild.service";
import { getDraftByGuild } from "@/services/draft/draft.service";
import { getSeasonStandings } from "@/services/matchup.service";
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
  const [guild, draft, standings] = await Promise.all([
    getGuildWithCritics(guildId),
    getDraftByGuild(guildId, currentSeasonYear()),
    getSeasonStandings(guildId, currentSeasonYear()),
  ]);

  if (!guild) notFound();

  return (
    <div className="space-y-8">
      <PageHeader
        title={guild.name}
        description={guild.description ?? `Season ${guild.season_year}`}
        actions={
          <div className="flex items-center gap-2">
            {draft && (
              <Button asChild size="sm" variant="outline">
                <Link href={`/guilds/${guildId}/draft`}>
                  <Film className="size-4 mr-1.5" />
                  {draft.status === "active" ? "Join Draft" : "View Draft"}
                </Link>
              </Button>
            )}
            <Button asChild size="sm">
              <Link href={`/guilds/${guildId}/matchups`}>
                <Trophy className="size-4 mr-1.5" />Matchups
              </Link>
            </Button>
          </div>
        }
      />

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left: standings */}
        <div className="lg:col-span-2 space-y-6">
          <div>
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">
              Season Standings
            </h2>
            {standings.standings.length > 0 ? (
              <StandingsTable standings={standings} />
            ) : (
              <p className="text-sm text-muted-foreground">No matchups played yet.</p>
            )}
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
                <span className="capitalize">{guild.draft_format}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground flex items-center gap-1.5"><Film className="size-3.5" />Roster size</span>
                <span>{guild.max_roster_size} movies</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Invite code</span>
                <Badge variant="outline" className="font-mono text-xs gap-1">
                  {guild.invite_code}
                  <Copy className="size-3" />
                </Badge>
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
              {guild.critics.map((c) => (
                <div key={c.critic_id} className="flex items-center gap-2">
                  <Avatar className="size-7">
                    <AvatarFallback className="text-xs">{c.critic_id.slice(-2).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <span className="text-sm flex-1">Critic</span>
                  <Badge variant={c.role === "owner" ? "gold" : "secondary"} className="text-xs capitalize">
                    {c.role}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Invite */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Invite a Critic</CardTitle>
            </CardHeader>
            <CardContent>
              <InviteForm guildId={guildId} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
