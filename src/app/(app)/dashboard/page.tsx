import type { Metadata } from "next";
import Link from "next/link";
import { Users } from "lucide-react";
import { getFeed } from "@/services/ratings.service";
import { latestWrappedYear, isWrappedOut, hasWrappedRatings } from "@/services/wrapped.service";
import { clockFor } from "@/utils/clock";
import { RatingFeed } from "@/components/ratings/RatingFeed";
import { monthLabel, openMonth } from "@/utils/challenge";
import { SectionLabel } from "@/components/layout/SectionLabel";
import { GuildCard } from "@/components/guild/GuildCard";
import { Button } from "@/components/ui/button";
import { getGuildsForCritic } from "@/services/guild.service";
import { getSeasonStandings, getMatchupByMonth } from "@/services/matchup.service";
import { MatchupCard } from "@/components/matchup/MatchupCard";
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK, MOCK_USER_ID } from "@/lib/flags";
import { JoinCodeForm } from "@/components/hero/JoinCodeForm";
import { GetStarted } from "@/components/dashboard/GetStarted";
import { FantasyTools } from "@/components/dashboard/FantasyTools";
import { FantasyBlog } from "@/components/dashboard/FantasyBlog";
import { DailyStreakCard } from "@/components/arcade/DailyStreakCard";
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

  const guilds = await getGuildsForCritic(userId);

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
      return {
        guild: g,
        record: row ? { wins: row.wins, losses: row.losses, rank: idx + 1, of: standings.standings.length } : undefined,
        matchup,
      };
    })
  );
  const matchups = perGuild.filter((x) => x.matchup);
  // Practice simulations don't use up a guild spot.
  const canAddGuild = guilds.filter((g) => !g.is_simulation).length < MAX_GUILDS;
  const [feed, upcoming] = await Promise.all([USE_MOCK ? [] : getFeed(userId, 6), getUpcomingPosterMovies(14)]);
  const wrappedYear = latestWrappedYear();
  const showWrapped = new Date().getUTCMonth() === 11 && isWrappedOut(wrappedYear) && !USE_MOCK && (await hasWrappedRatings(userId, wrappedYear));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">FlicksPicks Fantasy</p>
            <h1 className="text-3xl font-black tracking-tight">{guilds.length ? "Your guilds" : "Let\u2019s get your guild going"}</h1>
          </div>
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

      {guilds.length === 0 ? (
        <GetStarted />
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

      <FantasyTools />

      <FantasyBlog />

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <SectionLabel>Play today</SectionLabel>
          <Link href="/arcade" className="text-xs font-medium text-primary hover:underline">All games</Link>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <DailyStreakCard />
          <Link href="/arcade/monthly" className="block rounded-2xl border border-primary/40 bg-primary/5 p-5 transition hover:border-primary">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Monthly Challenge</p>
            <p className="mt-1 text-xl font-black">{monthLabel(openMonth())}: $100,000 to spend</p>
            <p className="mt-1 text-sm text-muted-foreground">3 movies, 2 actors and a director under the cap.</p>
          </Link>
          <Link href="/arcade/box-office" className="block rounded-2xl border p-5 transition hover:border-primary">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Box Office Call</p>
            <p className="mt-1 text-xl font-black">Call this weekend&apos;s openings</p>
            <p className="mt-1 text-sm text-muted-foreground">Closest to the real number wins. Your accuracy builds over time.</p>
          </Link>
        </div>
      </section>

      {showWrapped && (
        <Link
          href={`/wrapped/${userId}/${wrappedYear}`}
          className="block rounded-2xl bg-card p-5 ring-1 ring-primary/40 transition hover:ring-primary"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">It&apos;s here</p>
          <p className="text-2xl font-black">Your FlicksPicks Wrapped {wrappedYear}</p>
          <p className="text-sm text-muted-foreground">Your top movies, performances and directors of the year. Made to share.</p>
        </Link>
      )}

      <PosterRail movies={upcoming} title="Coming soon to theaters" subtitle="Your draft pool. Tap a poster to scout it." />

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <SectionLabel>From people you follow</SectionLabel>
          <Link href="/lobby" className="text-xs font-medium text-primary hover:underline">{feed.length ? "Open the Lobby" : "Find friends"}</Link>
        </div>
        {feed.length ? (
          <RatingFeed items={feed} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Rate movies you&apos;ve seen and follow friends to compare. Ratings run 1.0 to 10.0.
          </p>
        )}
      </section>

      {!canAddGuild && (
        <p className="text-center text-xs text-muted-foreground">You&apos;re in {MAX_GUILDS} guilds, the most on the free plan.</p>
      )}
    </div>
  );
}
