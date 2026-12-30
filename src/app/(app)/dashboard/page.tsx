import { FilmOfTheDay } from "@/components/daily/FilmOfTheDay";
import type { Metadata } from "next";
import Link from "next/link";
import { Users } from "lucide-react";
import { latestWrappedYear, isWrappedOut, hasWrappedRatings } from "@/services/wrapped.service";
import { clockFor } from "@/utils/clock";
import { monthLabel, openMonth } from "@/utils/challenge";
import { SectionLabel } from "@/components/layout/SectionLabel";
import { GuildTile } from "@/components/dashboard/GuildTile";
import { NeonTile } from "@/components/arcade/NeonTile";
import { CalendarRange, Target } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { Button } from "@/components/ui/button";
import { getGuildsForCritic } from "@/services/guild.service";
import { getSeasonStandings, getMatchupByMonth } from "@/services/matchup.service";
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK, MOCK_USER_ID } from "@/lib/flags";
import { JoinCodeForm } from "@/components/hero/JoinCodeForm";
import { GetStarted } from "@/components/dashboard/GetStarted";
import { FantasyTools } from "@/components/dashboard/FantasyTools";
import { FantasyBlog } from "@/components/dashboard/FantasyBlog";
import { DailyStreakCard } from "@/components/arcade/DailyStreakCard";
import { getPlayedDays } from "@/services/arcade-stats.service";
import { PosterRail } from "@/components/movie/PosterRail";
import { getUpcomingPosterMovies } from "@/services/movie.service";

export const metadata: Metadata = { title: "Fantasy" };

const MAX_GUILDS = 2;

export default async function DashboardPage() {
  let userId = MOCK_USER_ID;
  if (!USE_MOCK) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    userId = user?.id ?? MOCK_USER_ID;
  }

  // Things that don't depend on your guilds start right away, alongside them.
  const wrappedYear = latestWrappedYear();
  const upcomingP = getUpcomingPosterMovies(14);
  const playedP = USE_MOCK ? Promise.resolve([] as string[]) : getPlayedDays(userId).catch(() => [] as string[]);
  const wrappedP =
    new Date().getUTCMonth() === 11 && isWrappedOut(wrappedYear) && !USE_MOCK ? hasWrappedRatings(userId, wrappedYear).catch(() => false) : Promise.resolve(false);
  const guilds = await getGuildsForCritic(userId);
  const postersP = myRosterPosters(userId, guilds.map((g) => g.id));

  // Your record and rank in each guild, and this month's matchup there.
  const perGuild = await Promise.all(
    guilds.map(async (g) => {
      // Practice simulations run on their own calendar.
      const thisMonth = clockFor(g.sim_date).getUTCMonth() + 1;
      const [standings, monthMatchups] = await Promise.all([
        getSeasonStandings(g.id, g.season_year),
        getMatchupByMonth(g.id, g.season_year, thisMonth),
      ]);
      const idx = standings.standings.findIndex((r) => r.critic_id === userId);
      const row = idx >= 0 ? standings.standings[idx] : null;
      const matchup = monthMatchups.find((x) => x.critic_a_id === userId || x.critic_b_id === userId) ?? null;
      const mineA = matchup?.critic_a_id === userId;
      const opp = matchup ? (mineA ? matchup.critic_b : matchup.critic_a) : null;
      const score = (x: { total_score: number } | null | undefined) => (x ? Number(x.total_score) : null);
      return {
        guild: g,
        record: row ? { wins: row.wins, losses: row.losses, rank: idx + 1, of: standings.standings.length } : undefined,
        matchup: matchup
          ? {
              opponent: opp?.team_name || opp?.display_name || "Your rival",
              mine: score(mineA ? matchup.score_a : matchup.score_b),
              theirs: score(mineA ? matchup.score_b : matchup.score_a),
              final: !!matchup.is_final,
              bye: !!matchup.is_bye,
              won: matchup.winner_id ? matchup.winner_id === userId : null,
            }
          : null,
      };
    })
  );
  // Practice simulations don't use up a guild spot.
  const canAddGuild = guilds.filter((g) => !g.is_simulation).length < MAX_GUILDS;
  const [upcoming, rosterPosters, playedDays, showWrapped] = await Promise.all([upcomingP, postersP, playedP, wrappedP]);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-primary">Fantasy</p>
          <h1 className="text-4xl font-semibold sm:text-5xl">{guilds.length ? "Your guilds" : "Let’s get your guild going"}</h1>
        </div>
        {guilds.length > 0 && canAddGuild && (
          <div className="flex items-center gap-2">
            <JoinCodeForm />
            <Button asChild size="sm" variant="outline">
              <Link href="/guilds/new">
                <Users className="mr-1.5 size-4" />
                New guild
              </Link>
            </Button>
          </div>
        )}
      </div>

      {!USE_MOCK && <FilmOfTheDay userId={userId} />}

      {showWrapped && (
        <Link
          href={`/wrapped/${userId}/${wrappedYear}`}
          className="block rounded-2xl bg-card p-5 ring-1 ring-primary/40 transition hover:ring-primary"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">It&apos;s here</p>
          <p className="font-[family-name:var(--font-display)] text-2xl font-semibold">Your FlicksPicks Wrapped {wrappedYear}</p>
        </Link>
      )}

      {guilds.length === 0 ? (
        <GetStarted />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          {perGuild.map(({ guild, record, matchup }, i) => (
            <GuildTile
              key={guild.id}
              guild={guild}
              record={record}
              matchup={matchup}
              posters={rosterPosters.get(guild.id) ?? []}
              wide={perGuild.length === 1 || (perGuild.length % 2 === 1 && i === 0)}
            />
          ))}
        </div>
      )}

      <FantasyTools />

      <FantasyBlog images={upcoming.map((m) => m.backdrop_url ?? m.poster_url).filter((x): x is string => !!x).slice(0, 6)} />

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <SectionLabel>Play today</SectionLabel>
          <Link href="/arcade" className="text-xs font-medium text-primary hover:underline">All games</Link>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          <DailyStreakCard playedDays={playedDays} />
          <NeonTile href="/arcade/monthly" icon={CalendarRange} color="#f5b942" title="Monthly" line={`${monthLabel(openMonth())} · $100K cap`} />
          <NeonTile href="/arcade/box-office" icon={Target} color="#f5b942" title="Box Office" line="Call this weekend's openings" />
        </div>
      </section>

      <PosterRail movies={upcoming} title="Most anticipated" />

      {!canAddGuild && (
        <p className="text-center text-xs text-muted-foreground">You&apos;re in {MAX_GUILDS} guilds, the most on the free plan.</p>
      )}
    </div>
  );
}

/** Up to four posters from your own roster in each guild (movies only), for the guild tiles. */
async function myRosterPosters(userId: string, guildIds: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (USE_MOCK || !guildIds.length) return out;
  const admin = createAdminClient();
  const { data: drafts } = await admin.from("drafts").select("id, guild_id").in("guild_id", guildIds);
  if (!drafts?.length) return out;
  const { data: picks } = await admin
    .from("draft_picks")
    .select("draft_id, pick_number, movies(poster_url)")
    .eq("critic_id", userId)
    .in("draft_id", drafts.map((d) => d.id))
    .not("movie_id", "is", null)
    .order("pick_number");
  const guildOf = new Map(drafts.map((d) => [d.id, d.guild_id as string]));
  for (const p of (picks ?? []) as unknown as Array<{ draft_id: string; movies: { poster_url: string | null } | null }>) {
    const g = guildOf.get(p.draft_id);
    const src = p.movies?.poster_url;
    if (!g || !src) continue;
    const list = out.get(g) ?? [];
    if (list.length < 4 && !list.includes(src)) list.push(src);
    out.set(g, list);
  }
  return out;
}
