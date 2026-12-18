import type { Metadata } from "next";
import Link from "next/link";
import { Users } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionLabel } from "@/components/layout/SectionLabel";
import { GuildCard } from "@/components/guild/GuildCard";
import { EmptyState } from "@/components/layout/EmptyState";
import { Button } from "@/components/ui/button";
import { getGuildsForCritic } from "@/services/guild.service";
import { getSeasonStandings, getMatchupByMonth } from "@/services/matchup.service";
import { MatchupCard } from "@/components/matchup/MatchupCard";
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK, MOCK_USER_ID } from "@/lib/flags";
import { JoinCodeForm } from "@/components/hero/JoinCodeForm";

export const metadata: Metadata = { title: "My Guilds" };

const MAX_GUILDS = 2;

export default async function DashboardPage() {
  let userId = MOCK_USER_ID;
  if (!USE_MOCK) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    userId = user?.id ?? MOCK_USER_ID;
  }

  const guilds = await getGuildsForCritic(userId);

  // Your record and rank in each guild, and this month's matchup there.
  const thisMonth = new Date().getMonth() + 1;
  const perGuild = await Promise.all(
    guilds.map(async (g) => {
      const [standings, monthMatchups] = await Promise.all([
        getSeasonStandings(g.id, g.season_year),
        getMatchupByMonth(g.id, g.season_year, thisMonth),
      ]);
      const idx = standings.standings.findIndex((r) => r.critic_id === userId);
      const row = idx >= 0 ? standings.standings[idx] : null;
      const matchup = monthMatchups.find((x) => x.critic_a_id === userId || x.critic_b_id === userId) ?? null;
      return {
        guild: g,
        record: row ? { wins: row.wins, losses: row.losses, rank: idx + 1, of: standings.standings.length } : undefined,
        matchup,
      };
    })
  );
  const matchups = perGuild.filter((x) => x.matchup);
  const canAddGuild = guilds.length < MAX_GUILDS;

  return (
    <div className="space-y-8">
      <PageHeader
        title="My Guilds"
        description={USE_MOCK ? "Mock data mode" : undefined}
        actions={
          guilds.length > 0 && canAddGuild ? (
            <div className="flex items-center gap-2">
              <JoinCodeForm />
              <Button asChild size="sm">
                <Link href="/guilds/new">
                  <Users className="mr-1.5 size-4" />
                  New Guild
                </Link>
              </Button>
            </div>
          ) : undefined
        }
      />

      {guilds.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No guilds yet"
          description="Create a guild and invite friends, or enter a friend's invite code to join theirs."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <JoinCodeForm />
              <Button asChild size="sm">
                <Link href="/guilds/new">Create a Guild</Link>
              </Button>
            </div>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {perGuild.map(({ guild, record }) => (
            <GuildCard key={guild.id} guild={guild} record={record} />
          ))}
        </div>
      )}

      {matchups.length > 0 && (
        <section className="space-y-3">
          <SectionLabel>This month</SectionLabel>
          <div className="grid gap-4 md:grid-cols-2">
            {matchups.map(({ guild, matchup }) => (
              <Link key={matchup!.id} href={`/guilds/${guild.id}/matchups`} className="block space-y-1">
                <p className="text-xs text-muted-foreground">{guild.name}</p>
                <MatchupCard matchup={matchup!} />
              </Link>
            ))}
          </div>
        </section>
      )}

      {!canAddGuild && (
        <p className="text-center text-xs text-muted-foreground">You&apos;re in {MAX_GUILDS} guilds, the most on the free plan.</p>
      )}
    </div>
  );
}
