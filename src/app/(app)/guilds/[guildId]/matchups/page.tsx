import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { MonthPicker } from "@/components/matchup/MonthPicker";
import { MatchupCard } from "@/components/matchup/MatchupCard";
import { EmptyState } from "@/components/layout/EmptyState";
import { Trophy } from "lucide-react";
import { getGuildById } from "@/services/guild.service";
import { getMatchupByMonth, getMatchupsForGuild } from "@/services/matchup.service";

interface Props {
  params: Promise<{ guildId: string }>;
  searchParams: Promise<{ month?: string }>;
}

export const metadata: Metadata = { title: "Matchups" };

export default async function MatchupsPage({ params, searchParams }: Props) {
  const { guildId } = await params;
  const { month: monthParam } = await searchParams;
  const guild = await getGuildById(guildId);
  if (!guild) notFound();
  const seasonYear = guild.season_year;

  const allMatchups = await getMatchupsForGuild(guildId, seasonYear);
  const completedMonths = [...new Set(allMatchups.filter((m) => m.is_final).map((m) => m.month))];
  const scheduledMonths = new Set(allMatchups.map((m) => m.month));
  const thisMonth = new Date().getMonth() + 1;
  const parsed = monthParam ? parseInt(monthParam, 10) : NaN;
  const selectedMonth =
    parsed >= 1 && parsed <= 12
      ? parsed
      : scheduledMonths.has(thisMonth)
      ? thisMonth
      : (allMatchups[0]?.month ?? thisMonth);

  const matchups = await getMatchupByMonth(guildId, seasonYear, selectedMonth);

  return (
    <div className="space-y-6">
      <PageHeader title="Matchups" description="One head-to-head a month. Standings are on the guild Home tab." />

      {scheduledMonths.size > 1 && (
        <MonthPicker
          selectedMonth={selectedMonth}
          basePath={`/guilds/${guildId}/matchups`}
          completedMonths={completedMonths}
          months={[...scheduledMonths].sort((a, b) => a - b)}
        />
      )}

      <div className="max-w-3xl space-y-4">
          {matchups.length === 0 ? (
            <EmptyState
              icon={Trophy}
              title="No matchups this month"
              description={
                allMatchups.length === 0
                  ? "The schedule is created automatically when your guild finishes its draft."
                  : "Your guild's season doesn't include this month."
              }
            />
          ) : (
            matchups.map((matchup) => (
              <MatchupCard key={matchup.id} matchup={matchup} />
            ))
          )}
      </div>
    </div>
  );
}
