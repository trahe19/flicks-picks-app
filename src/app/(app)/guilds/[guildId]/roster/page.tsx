import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { RosterCard } from "@/components/roster/RosterCard";
import { EmptyState } from "@/components/layout/EmptyState";
import { Film } from "lucide-react";
import { getGuildWithCritics } from "@/services/guild.service";
import { getMovieWithStats } from "@/services/movie.service";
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
  const { data: rawData } = await supabase
    .from("rosters")
    .select("*, roster_movies(movie_id), profiles(display_name)")
    .eq("guild_id", guildId)
    .eq("season_year", seasonYear);

  // Without generated Supabase types the join infers as never[]; cast to the known shape.
  const rostersData = (rawData ?? []) as unknown as RosterRow[];

  return (
    <div className="space-y-6">
      <PageHeader title="Rosters" description={`${guild.name} · Season ${seasonYear}`} />
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {rostersData.map((roster) => (
          <RosterCard
            key={roster.id}
            criticName={roster.profiles?.display_name ?? "Critic"}
            movies={[]}
          />
        ))}
      </div>
    </div>
  );
}
