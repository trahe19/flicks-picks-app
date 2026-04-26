import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { MonthPicker } from "@/components/matchup/MonthPicker";
import { MatchupCard } from "@/components/matchup/MatchupCard";
import { StandingsTable } from "@/components/matchup/StandingsTable";
import { EmptyState } from "@/components/layout/EmptyState";
import { Trophy } from "lucide-react";
import { getGuildById } from "@/services/guild.service";
import { getMatchupByMonth, getMatchupsForGuild, getSeasonStandings } from "@/services/matchup.service";
import { currentSeasonYear } from "@/utils/season";

interface Props {
  params: Promise<{ guildId: string }>;
  searchParams: Promise<{ month?: string }>;
}

export const metadata: Metadata = { title: "Matchups" };

export default async function MatchupsPage({ params, searchParams }: Props) {
  const { guildId } = await params;
  const { month: monthParam } = await searchParams;
  const seasonYear = currentSeasonYear();

  const guild = await getGuildById(guildId);
  if (!guild) notFound();

  const allMatchups = await getMatchupsForGuild(guildId, seasonYear);
  const completedMonths = [...new Set(allMatchups.filter((m) => m.winner_id !== null).map((m) => m.month))];
  const selectedMonth = monthParam ? parseInt(monthParam, 10) : (completedMonths[completedMonths.length - 1] ?? new Date().getMonth() + 1);

  const [matchups, standings] = await Promise.all([
    getMatchupByMonth(guildId, seasonYear, selectedMonth),
    getSeasonStandings(guildId, seasonYear),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Matchups"
        description={`${guild.name} · Season ${seasonYear}`}
      />

      <MonthPicker
        selectedMonth={selectedMonth}
        basePath={`/guilds/${guildId}/matchups`}
        completedMonths={completedMonths}
      />

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          {matchups.length === 0 ? (
            <EmptyState
              icon={Trophy}
              title="No matchups this month"
              description="Matchups are generated at the start of each month."
            />
          ) : (
            matchups.map((matchup) => (
              <MatchupCard key={matchup.id} matchup={matchup} />
            ))
          )}
        </div>

        <div>
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">
            Season Standings
          </h2>
          <StandingsTable standings={standings} />
        </div>
      </div>
    </div>
  );
}
