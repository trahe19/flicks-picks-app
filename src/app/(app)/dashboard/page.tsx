import type { Metadata } from "next";
import Link from "next/link";
import { Trophy, Users, Film, Star } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionLabel } from "@/components/layout/SectionLabel";
import { StatsCard } from "@/components/dashboard/StatsCard";
import { GuildCard } from "@/components/guild/GuildCard";
import { EmptyState } from "@/components/layout/EmptyState";
import { Button } from "@/components/ui/button";
import { getGuildsForCritic } from "@/services/guild.service";
import { getSeasonStandings, getMatchupByMonth } from "@/services/matchup.service";
import { MatchupCard } from "@/components/matchup/MatchupCard";
import { createClient } from "@/lib/supabase/server";
import { currentSeasonYear } from "@/utils/season";
import { USE_MOCK, MOCK_USER_ID } from "@/lib/flags";
import { JoinCodeForm } from "@/components/hero/JoinCodeForm";

async function countMyRosterMovies(userId: string, seasonYear: number): Promise<number> {
  if (USE_MOCK) return 0;
  const supabase = await createClient();
  const { count } = await supabase
    .from("roster_movies")
    .select("movie_id, rosters!inner(critic_id, season_year)", { count: "exact", head: true })
    .eq("rosters.critic_id", userId)
    .eq("rosters.season_year", seasonYear);
  return count ?? 0;
}

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  let userId = MOCK_USER_ID;
  if (!USE_MOCK) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    userId = user?.id ?? MOCK_USER_ID;
  }

  const guilds = await getGuildsForCritic(userId);
  const seasonYear = currentSeasonYear();

  // Totals across every guild this critic plays in
  const allStandings = await Promise.all(guilds.map((g) => getSeasonStandings(g.id, g.season_year)));
  const mine = allStandings
    .map((st) => st.standings.find((row) => row.critic_id === userId))
    .filter((row): row is NonNullable<typeof row> => Boolean(row));
  const myStanding = mine.length
    ? {
        wins: mine.reduce((n, r) => n + r.wins, 0),
        losses: mine.reduce((n, r) => n + r.losses, 0),
        points_for: mine.reduce((n, r) => n + r.points_for, 0),
      }
    : null;
  const moviesDrafted = await countMyRosterMovies(userId, seasonYear);

  // My live matchup in each guild this month
  const thisMonth = new Date().getMonth() + 1;
  const monthMatchups = await Promise.all(
    guilds.map(async (g) => {
      const list = await getMatchupByMonth(g.id, seasonYear, thisMonth);
      const m = list.find((x) => x.critic_a_id === userId || x.critic_b_id === userId);
      return m ? { guild: g, matchup: m } : null;
    })
  );
  const myMatchups = monthMatchups.filter((x): x is NonNullable<typeof x> => x !== null);

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Guilds"
        description={USE_MOCK ? "Mock data mode" : `Season ${seasonYear}`}
        actions={
          guilds.length === 0 ? undefined : (
          <div className="flex flex-wrap items-center gap-2">
            <JoinCodeForm />
            <Button asChild size="sm">
              <Link href="/guilds/new">
                <Users className="size-4 mr-1.5" />New Guild
              </Link>
            </Button>
          </div>
          )
        }
      />

      {/* Stats row */}
      {guilds.length > 0 && (
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
        <StatsCard
          label="My Guilds"
          value={guilds.length}
          subValue="of 2 max (free)"
          icon={Users}
        />
        <StatsCard
          label="Season Wins"
          value={myStanding?.wins ?? 0}
          subValue={myStanding ? `${myStanding.wins}W – ${myStanding.losses}L` : "No matchups yet"}
          icon={Trophy}
          trend={myStanding && myStanding.wins > myStanding.losses ? "up" : "neutral"}
        />
        <StatsCard
          label="Points For"
          value={myStanding?.points_for.toFixed(1) ?? "—"}
          icon={Star}
        />
        <StatsCard
          label="Movies Drafted"
          value={moviesDrafted}
          subValue="Across all guilds"
          icon={Film}
        />
      </div>
      )}

      {myMatchups.length > 0 && (
        <div className="space-y-3">
          <SectionLabel>This Month&apos;s Matchups</SectionLabel>
          <div className="grid gap-4 md:grid-cols-2">
            {myMatchups.map(({ guild, matchup }) => (
              <Link key={matchup.id} href={`/guilds/${guild.id}/matchups`} className="block space-y-1">
                <p className="text-xs text-muted-foreground">{guild.name}</p>
                <MatchupCard matchup={matchup} />
              </Link>
            ))}
          </div>
        </div>
      )}

      {guilds.length > 0 && <SectionLabel>Guilds</SectionLabel>}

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
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {guilds.map((guild) => (
            <GuildCard key={guild.id} guild={guild} />
          ))}
        </div>
      )}
    </div>
  );
}
