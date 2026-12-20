import { clockFor } from "@/utils/clock";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { TradesBoard, type TradeCritic } from "@/components/gameplay/TradesBoard";
import { getGuildWithCritics } from "@/services/guild.service";
import { getTrades, processDueTrades, MAX_TRADE_SIZE } from "@/services/trade.service";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isMovieLocked } from "@/utils/lineup";

export const metadata: Metadata = { title: "Trades" };

interface Props {
  params: Promise<{ guildId: string }>;
  searchParams: Promise<{ with?: string }>;
}

export default async function TradesPage({ params, searchParams }: Props) {
  const { guildId } = await params;
  const { with: partner } = await searchParams;
  const guild = await getGuildWithCritics(guildId);
  if (!guild) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Finish any trades whose 24-hour review is over without waiting for the nightly job.
  const now = clockFor(guild.sim_date);
  await processDueTrades(guildId, now);

  const admin = createAdminClient();
  const [trades, { data: rosters }] = await Promise.all([
    getTrades(guildId),
    admin
      .from("rosters")
      .select("critic_id, profiles(display_name), roster_movies(movies(id, title, poster_url, release_date))")
      .eq("guild_id", guildId)
      .eq("season_year", guild.season_year),
  ]);
  type Raw = {
    critic_id: string;
    profiles: { display_name: string } | null;
    roster_movies: Array<{ movies: { id: string; title: string; poster_url: string | null; release_date: string | null } | null }>;
  };
  const critics: TradeCritic[] = ((rosters ?? []) as unknown as Raw[]).map((r) => ({
    id: r.critic_id,
    name: r.critic_id === user.id ? "You" : r.profiles?.display_name ?? "Critic",
    movies: r.roster_movies
      .filter((rm) => rm.movies)
      .map((rm) => ({ ...rm.movies!, locked: isMovieLocked(rm.movies!.release_date, now) }))
      .sort((a, b) => (a.release_date ?? "9").localeCompare(b.release_date ?? "9")),
  }));

  return (
    <div className="space-y-6">
      <Link href={`/guilds/${guildId}/roster`} className="text-sm text-muted-foreground hover:text-foreground">← League</Link>
      <PageHeader
        title={partner ? "Propose a trade" : "Trades"}
        description={
          (partner
            ? "Pick up to 3 movies each side. Once they accept, the trade goes through after 24 hours unless the commissioner vetoes it."
            : "Trade history and open offers. To start a trade, open League and tap Trade on a team.") +
          (guild.is_simulation ? " Bots answer right away; in a practice league, accepted trades go through on your next calendar jump." : "")
        }
      />
      <TradesBoard
        guildId={guildId}
        me={user.id}
        isOwner={guild.owner_id === user.id}
        critics={critics}
        trades={trades}
        maxSize={MAX_TRADE_SIZE}
        initialPartner={partner}
      />
    </div>
  );
}
