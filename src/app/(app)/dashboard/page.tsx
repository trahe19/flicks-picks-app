import type { Metadata } from "next";
import Link from "next/link";
import { Trophy, Users, Film, Star } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatsCard } from "@/components/dashboard/StatsCard";
import { GuildCard } from "@/components/guild/GuildCard";
import { EmptyState } from "@/components/layout/EmptyState";
import { Button } from "@/components/ui/button";
import { getGuildsForCritic } from "@/services/guild.service";
import { getSeasonStandings } from "@/services/matchup.service";
import { createClient } from "@/lib/supabase/server";
import { currentSeasonYear } from "@/utils/season";

export const metadata: Metadata = { title: "Dashboard" };

const MOCK_USER_ID = "mock-user-1";

export default async function DashboardPage() {
  const isMock = process.env.NEXT_PUBLIC_USE_MOCK_DATA === "true";

  let userId = MOCK_USER_ID;
  if (!isMock) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    userId = user?.id ?? MOCK_USER_ID;
  }

  const guilds = await getGuildsForCritic(userId);
  const seasonYear = currentSeasonYear();

  // Aggregate a rough stats snapshot from first guild
  const firstGuildStandings = guilds[0]
    ? await getSeasonStandings(guilds[0].id, seasonYear)
    : null;

  const myStanding = firstGuildStandings?.standings.find((s) => s.critic_id === userId);

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={`Season ${seasonYear} · ${isMock ? "Mock data mode" : "Live"}`}
        actions={
          <Button asChild size="sm">
            <Link href="/guilds/new">
              <Users className="size-4 mr-1.5" />New Guild
            </Link>
          </Button>
        }
      />

      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
        <StatsCard
          label="My Guilds"
          value={guilds.length}
          subValue={`of 2 max (free)`}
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
          value="—"
          subValue="Across all guilds"
          icon={Film}
        />
      </div>

      {/* Guilds */}
      <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4">
        My Guilds
      </h2>

      {guilds.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No guilds yet"
          description="Create a guild or ask a friend to send you an invite link."
          action={
            <Button asChild size="sm">
              <Link href="/guilds/new">Create a Guild</Link>
            </Button>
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
