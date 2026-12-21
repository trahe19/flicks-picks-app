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
import { formatRelease } from "@/components/gameplay/MiniPoster";
import { bucksLeft } from "@/services/vault.service";
import { projectMovies, projectTalent } from "@/services/projections.service";
import { isPremium } from "@/services/premium.service";
import { releaseMonth } from "@/utils/lineup";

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
      .select("critic_id, profiles(display_name), roster_movies(banked_at, movies(id, title, poster_url, release_date)), roster_people(person_id, role, banked_at, people(name, profile_url))")
      .eq("guild_id", guildId)
      .eq("season_year", guild.season_year),
  ]);
  type Raw = {
    critic_id: string;
    profiles: { display_name: string } | null;
    roster_movies: Array<{ banked_at: string | null; movies: { id: string; title: string; poster_url: string | null; release_date: string | null } | null }>;
    roster_people: Array<{ person_id: string; role: "actor" | "director"; banked_at: string | null; people: { name: string; profile_url: string | null } | null }>;
  };
  const admin2 = createAdminClient();
  const { data: g } = await admin2.from("guilds").select("trade_bucks, vault_budget").eq("id", guildId).single();
  const raw = (rosters ?? []) as unknown as Raw[];
  const bucks = await Promise.all(raw.map((r) => bucksLeft(admin2, guildId, guild.season_year, r.critic_id, g?.vault_budget ?? 100)));
  const today = now.toISOString().slice(0, 10);
  const [movieProj, talentProj, premium] = await Promise.all([
    projectMovies(raw.flatMap((r) => r.roster_movies.filter((rm) => rm.movies && !rm.banked_at && (rm.movies.release_date ?? "") > today).map((rm) => rm.movies!.id))),
    projectTalent(raw.flatMap((r) => (r.roster_people ?? []).map((p) => ({ person_id: p.person_id, role: p.role }))), today, `${guild.season_year}-12-31`),
    isPremium(user.id),
  ]);
  const critics: TradeCritic[] = raw.map((r, i) => ({
    id: r.critic_id,
    name: r.critic_id === user.id ? "You" : r.profiles?.display_name ?? "Critic",
    bucks: Math.max(0, bucks[i]),
    assets: [
      ...r.roster_movies
        .filter((rm) => rm.movies)
        .sort((a, b) => (a.movies!.release_date ?? "9").localeCompare(b.movies!.release_date ?? "9"))
        .map((rm) => ({
          key: `movie:${rm.movies!.id}`,
          kind: "movie" as const,
          title: rm.movies!.title,
          image: rm.movies!.poster_url,
          sub: rm.banked_at ? "Finished" : formatRelease(rm.movies!.release_date),
          locked: isMovieLocked(rm.movies!.release_date, now),
          proj: movieProj.get(rm.movies!.id) ?? 0,
          month: rm.banked_at ? null : releaseMonth(rm.movies!.release_date, guild.season_year),
        })),
      ...(r.roster_people ?? []).map((p) => ({
        key: `${p.role}:${p.person_id}`,
        kind: p.role,
        title: p.people?.name ?? "Talent",
        image: p.people?.profile_url ?? null,
        sub: p.banked_at ? "Finished" : p.role === "actor" ? "Actor" : "Director",
        locked: false,
        proj: talentProj.get(`${p.role}:${p.person_id}`) ?? 0,
        month: null,
      })),
    ],
  }));

  return (
    <div className="space-y-6">
      <Link href={`/guilds/${guildId}/roster`} className="text-sm text-muted-foreground hover:text-foreground">← All Teams</Link>
      <PageHeader
        title={partner ? "Propose a trade" : "Trades"}
        description={
          (partner
            ? "Pick movies, actors or directors, and add Vault Bucks if you like. Once they accept, the trade goes through after 24 hours unless the commissioner vetoes it."
            : "Trade history and open offers. To start a trade, open All Teams and tap Trade on a team.") +
          (guild.is_simulation ? " Bots answer right away; in a practice guild, accepted trades go through on your next calendar jump." : "")
        }
      />
      <TradesBoard
        guildId={guildId}
        me={user.id}
        isOwner={guild.owner_id === user.id}
        critics={critics}
        trades={trades}
        maxSize={MAX_TRADE_SIZE}
        bucksEnabled={g?.trade_bucks !== false}
        premium={premium}
        initialPartner={partner}
      />
    </div>
  );
}
