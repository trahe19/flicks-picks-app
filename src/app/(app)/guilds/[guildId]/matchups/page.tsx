import { clockFor } from "@/utils/clock";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { MonthPicker } from "@/components/matchup/MonthPicker";
import Link from "next/link";
import { BoxScore } from "@/components/matchup/BoxScore";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/layout/EmptyState";
import { Trophy } from "lucide-react";
import { getGuildById } from "@/services/guild.service";
import { getMatchupByMonth, getMatchupsForGuild } from "@/services/matchup.service";

interface Props {
  params: Promise<{ guildId: string }>;
  searchParams: Promise<{ month?: string; m?: string }>;
}

export const metadata: Metadata = { title: "Matchups" };

export default async function MatchupsPage({ params, searchParams }: Props) {
  const { guildId } = await params;
  const { month: monthParam, m: matchupParam } = await searchParams;
  const guild = await getGuildById(guildId);
  if (!guild) notFound();
  const seasonYear = guild.season_year;

  const allMatchups = await getMatchupsForGuild(guildId, seasonYear);
  const completedMonths = [...new Set(allMatchups.filter((m) => m.is_final).map((m) => m.month))];
  const scheduledMonths = new Set(allMatchups.map((m) => m.month));
  const thisMonth = clockFor(guild.sim_date).getUTCMonth() + 1;
  const parsed = monthParam ? parseInt(monthParam, 10) : NaN;
  const selectedMonth =
    parsed >= 1 && parsed <= 12
      ? parsed
      : scheduledMonths.has(thisMonth)
      ? thisMonth
      : (allMatchups[0]?.month ?? thisMonth);

  const matchups = await getMatchupByMonth(guildId, seasonYear, selectedMonth);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const games = matchups.filter((x) => !x.is_bye);
  const selected =
    games.find((x) => x.id === matchupParam) ??
    games.find((x) => x.critic_a_id === user?.id || x.critic_b_id === user?.id) ??
    games[0];
  const name = (c: (typeof games)[number]["critic_a"]) => c.team_name?.trim() || c.display_name;
  const byes = matchups.filter((x) => x.is_bye);

  return (
    <div className="space-y-6">
      <PageHeader title="Matchups" />

      {scheduledMonths.size > 1 && (
        <MonthPicker
          selectedMonth={selectedMonth}
          basePath={`/guilds/${guildId}/matchups`}
          completedMonths={completedMonths}
          months={[...scheduledMonths].sort((a, b) => a - b)}
        />
      )}

      {games.length === 0 ? (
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
        <div className="space-y-6">
          {games.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {games.map((g) => (
                <Link
                  key={g.id}
                  href={`/guilds/${guildId}/matchups?month=${selectedMonth}&m=${g.id}`}
                  className={cn(
                    "min-w-44 shrink-0 rounded-lg border px-3 py-2 text-xs",
                    g.id === selected?.id ? "border-primary bg-primary/10" : "hover:bg-accent/40"
                  )}
                >
                  {[["a", g.critic_a, g.score_a], ["b", g.critic_b, g.score_b]].map(([k, c, sc]) => (
                    <div key={k as string} className="flex justify-between gap-2">
                      <span className="truncate">{name(c as (typeof games)[number]["critic_a"])}</span>
                      <span className="tabular-nums">{Number((sc as { total_score: number } | null)?.total_score ?? 0).toFixed(1)}</span>
                    </div>
                  ))}
                </Link>
              ))}
            </div>
          )}
          {selected && (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                {selected.is_final ? "Final" : "Live: updates daily. Profit counts once each movie's 4 weeks are final. A movie with no box office reported yet can't score below 0."}
              </p>
              <BoxScore matchup={selected} today={clockFor(guild.sim_date).toISOString().slice(0, 10)} />
            </div>
          )}
          {byes.length > 0 && (
            <p className="text-xs text-muted-foreground">On a bye this month: {byes.map((b) => name(b.critic_a)).join(", ")}</p>
          )}
        </div>
      )}
    </div>
  );
}
