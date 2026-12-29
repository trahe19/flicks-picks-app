import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getProfilesByIds } from "@/services/auth.service";
import { loadRosterTalent } from "@/services/talent.service";
import { createAdminClient } from "@/lib/supabase/admin";
import { releaseMonth } from "@/utils/lineup";
import { RosterCard } from "@/components/roster/RosterCard";
import { EmptyState } from "@/components/layout/EmptyState";
import { Film } from "lucide-react";
import { getGuildWithCritics } from "@/services/guild.service";
import { clockFor } from "@/utils/clock";
import { getMovieWithStats, getRosterMovies } from "@/services/movie.service";
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK } from "@/lib/flags";
import type { MovieWithStats } from "@/types";
import { ProfileLink } from "@/components/profile/ProfileLink";

interface Props {
  params: Promise<{ guildId: string }>;
}

export const metadata: Metadata = { title: "All Teams" };

export default async function RosterPage({ params }: Props) {
  const { guildId } = await params;
  const guild = await getGuildWithCritics(guildId);
  if (!guild) notFound();
  const seasonYear = guild.season_year;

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
  const [moviesByRoster, talentByRoster] = await Promise.all([
    getRosterMovies(rosters.map((r) => r.id)),
    loadRosterTalent(createAdminClient(), rosters.map((r) => r.id)),
  ]);

  const seasonPoints = new Map<string, number>();
  for (const row of (scoreRows ?? []) as Array<{ critic_id: string; total_score: number }>) {
    seasonPoints.set(row.critic_id, (seasonPoints.get(row.critic_id) ?? 0) + Number(row.total_score));
  }

  const sorted = [...rosters].sort(
    (a, b) =>
      (seasonPoints.get(b.critic_id) ?? 0) - (seasonPoints.get(a.critic_id) ?? 0) ||
      (a.critic_id === user?.id ? -1 : b.critic_id === user?.id ? 1 : 0)
  );

  const { data: lastDraft } = await supabase
    .from("drafts")
    .select("status")
    .eq("guild_id", guildId)
    .order("created_at", { ascending: false })
    .limit(1);
  const drafted = lastDraft?.[0]?.status === "completed";
  const profiles = await getProfilesByIds(guild.critics.map((c) => c.critic_id));

  return (
    <div className="space-y-6">
      <PageHeader
        title="All Teams"
        description={`${guild.critics.length} critics`}
        actions={
          drafted ? (
            <div className="flex gap-2">
              <Button asChild size="sm" variant="outline">
                <Link href={`/guilds/${guildId}/trades`}>Trade history</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href={`/guilds/${guildId}/draft`}>Draft results</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href={`/guilds/${guildId}/history`}>History</Link>
              </Button>
            </div>
          ) : undefined
        }
      />
      {sorted.length === 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {guild.critics.map((c) => {
            const p = profiles.find((x) => x.id === c.critic_id);
            return (
              <div key={c.critic_id} className="flex items-center justify-between rounded-xl border px-4 py-3">
                {p?.is_bot ? (
                  <span className="text-sm font-medium">{p?.display_name ?? "Critic"}</span>
                ) : (
                  <ProfileLink id={c.critic_id} className="text-sm font-medium">{p?.display_name ?? "Critic"}</ProfileLink>
                )}
                <span className="flex gap-1">
                  {p?.is_bot && <Badge variant="outline">Bot</Badge>}
                  <Badge variant={c.role === "owner" ? "gold" : "secondary"} className="capitalize">
                    {c.role}
                  </Badge>
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {sorted.map((roster) => (
            <RosterCard
              key={roster.id}
              criticName={roster.critic_id === user?.id ? "Your" : roster.profiles?.display_name ?? "Critic"}
              isMine={roster.critic_id === user?.id}
              today={clockFor(guild.sim_date).toISOString().slice(0, 10)}
              seasonPoints={seasonPoints.get(roster.critic_id) ?? 0}
              action={
                drafted && user && roster.critic_id !== user.id ? (
                  <Button asChild size="sm" variant="outline" className="h-7 px-2 text-xs">
                    <Link href={`/guilds/${guildId}/trades?with=${roster.critic_id}`}>Trade</Link>
                  </Button>
                ) : undefined
              }
              movies={moviesByRoster.get(roster.id) ?? []}
              talent={(talentByRoster.get(roster.id) ?? []).map((t) => ({
                person_id: t.person_id,
                name: t.name,
                role: t.role,
                profile_url: t.profile_url,
                movies: t.credits.filter((c) => releaseMonth(c.release_date, seasonYear) !== null).map((c) => c.title),
              }))}
            />
          ))}
        </div>
      )}
    </div>
  );
}
