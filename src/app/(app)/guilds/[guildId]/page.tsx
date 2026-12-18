import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NextStepCard } from "@/components/guild/NextStepCard";
import { PracticeBotsCard } from "@/components/guild/PracticeBotsCard";
import { ShareInvite } from "@/components/guild/ShareInvite";
import { MiniPoster, formatRelease } from "@/components/gameplay/MiniPoster";
import { SectionLabel } from "@/components/layout/SectionLabel";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StandingsTable } from "@/components/matchup/StandingsTable";
import { getGuildWithCritics } from "@/services/guild.service";
import { getDraftByGuild } from "@/services/draft/draft.service";
import { getSeasonStandings } from "@/services/matchup.service";
import { getProfilesByIds } from "@/services/auth.service";
import { getLineup } from "@/services/lineup.service";
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK, MOCK_USER_ID } from "@/lib/flags";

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

  let currentUserId: string | null = null;
  if (USE_MOCK) {
    currentUserId = MOCK_USER_ID;
  } else {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    currentUserId = user?.id ?? null;
  }

  const guild = await getGuildWithCritics(guildId);
  if (!guild) notFound();
  const [draft, standings] = await Promise.all([
    getDraftByGuild(guildId, guild.season_year),
    getSeasonStandings(guildId, guild.season_year),
  ]);

  const isOwner = guild.owner_id === currentUserId;
  const drafted = draft?.status === "completed";
  const draftStarted = draft?.status === "active" || drafted;
  const criticProfiles = await getProfilesByIds(guild.critics.map((c) => c.critic_id));
  const botCount = criticProfiles.filter((p) => p.is_bot).length;

  // After the draft: my next few releases, so lineup calls are one click away.
  const today = new Date().toISOString().slice(0, 10);
  const upcoming =
    drafted && currentUserId && !USE_MOCK
      ? (await getLineup(guildId, currentUserId)).months
          .flatMap((m) => m.entries)
          .filter((e) => e.movie.release_date && e.movie.release_date >= today)
          .sort((a, b) => (a.movie.release_date ?? "").localeCompare(b.movie.release_date ?? ""))
          .slice(0, 5)
      : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{guild.name}</h1>
        {guild.description && <p className="mt-1 text-sm text-muted-foreground">{guild.description}</p>}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <NextStepCard
            guildId={guildId}
            isOwner={isOwner}
            criticCount={guild.critics.length}
            inviteCode={guild.invite_code}
            draft={draft}
            seasonYear={guild.season_year}
          />
          <div>
            <SectionLabel>Standings</SectionLabel>
            <StandingsTable standings={standings} />
          </div>
        </div>

        <div className="space-y-4">
          {!draftStarted && isOwner && (
            <PracticeBotsCard guildId={guildId} botCount={botCount} criticCount={guild.critics.length} />
          )}
          {!draftStarted && guild.critics.length >= 2 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Invite more critics</CardTitle>
              </CardHeader>
              <CardContent>
                <ShareInvite inviteCode={guild.invite_code} />
              </CardContent>
            </Card>
          )}
          {upcoming.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Coming up on your team</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {upcoming.map((e) => (
                  <Link
                    key={e.movie.id}
                    href={`/guilds/${guildId}/lineup`}
                    className="flex items-center gap-3 rounded-lg p-1.5 hover:bg-accent/40"
                  >
                    <MiniPoster src={e.movie.poster_url} title={e.movie.title} className="h-11 w-8" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{e.movie.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatRelease(e.movie.release_date)} · {e.starting ? "Starting" : "Bench"}
                      </p>
                    </div>
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
