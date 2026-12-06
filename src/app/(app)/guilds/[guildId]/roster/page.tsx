import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { RosterCard } from "@/components/roster/RosterCard";
import { EmptyState } from "@/components/layout/EmptyState";
import { Film } from "lucide-react";
import { getGuildWithCritics } from "@/services/guild.service";
import { getMovieWithStats, getRosterMovies } from "@/services/movie.service";
import { currentSeasonYear } from "@/utils/season";
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK } from "@/lib/flags";
import type { MovieWithStats } from "@/types";

type RosterRow = {
  id: string;
  critic_id: string;
  profiles: { display_name: string } | null;
  roster_movies: { movie_id: string }[];
};

interface Props {
  params: Promise<{ guildId: string }>;
}

export const metadata: Metadata = { title: "Rosters" };

export default async function RosterPage({ params }: Props) {
  const { guildId } = await params;
  const seasonYear = currentSeasonYear();

  const guild = await getGuildWithCritics(guildId);
  if (!guild) notFound();

  if (USE_MOCK) {
    const { default: rosters } = await import("@/mocks/data/rosters.json");
    const { default: rosterMovies } = await import("@/mocks/data/roster_movies.json");
    const { default: profiles } = await import("@/mocks/data/profiles.json");

    const guildRosters = rosters.filter(
      (r) => r.guild_id === guildId && r.season_year === seasonYear
    );

    const rosterData: Array<{ name: string; movies: MovieWithStats[] }> = await Promise.all(
      guildRosters.map(async (roster) => {
        const movieIds = rosterMovies
          .filter((rm) => rm.roster_id === roster.id)
          .map((rm) => rm.movie_id);
        const movies = await Promise.all(movieIds.map((id) => getMovieWithStats(id)));
        const profile = profiles.find((p) => p.id === roster.critic_id);
        return {
          name: profile?.display_name ?? "Unknown",
          movies: movies.filter(Boolean) as MovieWithStats[],
        };
      })
    );

    return (
      <div className="space-y-6">
        <PageHeader title="Rosters" description={`${guild.name} · Season ${seasonYear}`} />
        {rosterData.length === 0 ? (
          <EmptyState icon={Film} title="No rosters yet" description="Rosters are created after the draft." />
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {rosterData.map(({ name, movies }) => (
              <RosterCard key={name} criticName={name} movies={movies} />
            ))}
          </div>
        )}
      </div>
    );
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [{ data: rawData }, { data: scoreRows }] = await Promise.all([
    supabase
      .from("rosters")
      .select("id, critic_id, profiles(display_name)")
      .eq("guild_id", guildId)
      .eq("season_year", seasonYear),
    supabase
      .from("matchup_scores")
      .select("critic_id, total_score, matchups!inner(guild_id, season_year)")
      .eq("matchups.guild_id", guildId)
      .eq("matchups.season_year", seasonYear),
  ]);

  type LiveRoster = { id: string; critic_id: string; profiles: { display_name: string } | null };
  const rosters = (rawData ?? []) as unknown as LiveRoster[];
  const moviesByRoster = await getRosterMovies(rosters.map((r) => r.id));

  const seasonPoints = new Map<string, number>();
  for (const row of (scoreRows ?? []) as Array<{ critic_id: string; total_score: number }>) {
    seasonPoints.set(row.critic_id, (seasonPoints.get(row.critic_id) ?? 0) + Number(row.total_score));
  }

  const sorted = [...rosters].sort(
    (a, b) =>
      (seasonPoints.get(b.critic_id) ?? 0) - (seasonPoints.get(a.critic_id) ?? 0) ||
      (a.critic_id === user?.id ? -1 : b.critic_id === user?.id ? 1 : 0)
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Rosters" description={`${guild.name} · Season ${seasonYear}`} />
      {sorted.length === 0 ? (
        <EmptyState icon={Film} title="No rosters yet" description="Rosters fill up during the draft." />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {sorted.map((roster) => (
            <RosterCard
              key={roster.id}
              criticName={roster.critic_id === user?.id ? "Your" : roster.profiles?.display_name ?? "Critic"}
              isMine={roster.critic_id === user?.id}
              seasonPoints={seasonPoints.get(roster.critic_id) ?? 0}
              movies={moviesByRoster.get(roster.id) ?? []}
            />
          ))}
        </div>
      )}
    </div>
  );
}
