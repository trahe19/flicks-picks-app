import { clockFor } from "@/utils/clock";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { EmptyState } from "@/components/layout/EmptyState";
import { Film } from "lucide-react";
import { LineupBoard } from "@/components/gameplay/LineupBoard";
import { getGuildWithCritics } from "@/services/guild.service";
import { getLineup } from "@/services/lineup.service";
import { createClient } from "@/lib/supabase/server";
import { seasonMonths, MONTH_NAMES } from "@/utils/season";
import { TeamNameEditor } from "@/components/gameplay/TeamNameEditor";
import { getTalentLineup } from "@/services/talent.service";
import { getSeasonStandings, getMatchupsForGuild } from "@/services/matchup.service";
import type { MatchupWithScores } from "@/types";

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

type MatchRow = Omit<MatchupWithScores, "critic_a" | "critic_b" | "score_a" | "score_b"> & {
  matchup_scores?: Array<{ critic_id: string; total_score: number }> | null;
};

function MiniMatch({ label, m, me, guildId }: { label: string; m: MatchRow; me: string; guildId: string }) {
  const score = (id: string) => Number(m.matchup_scores?.find((s) => s.critic_id === id)?.total_score ?? 0);
  const opp = m.critic_a_id === me ? m.critic_b_id : m.critic_a_id;
  const mine = score(me);
  const theirs = score(opp);
  return (
    <Link href={`/guilds/${guildId}/matchups?month=${m.month}&m=${m.id}`} className="ticket rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 hover:border-primary/50">
      <p className="eyebrow text-[11px] text-muted-foreground">{label}</p>
      <p className="num text-xl">
        {mine.toFixed(1)} – {theirs.toFixed(1)}{" "}
        {m.is_final && <span className={mine > theirs ? "text-green-500" : mine < theirs ? "text-destructive" : ""}>{mine > theirs ? "W" : mine < theirs ? "L" : "T"}</span>}
      </p>
    </Link>
  );
}

export const metadata: Metadata = { title: "My Team" };

interface Props {
  params: Promise<{ guildId: string }>;
}

export default async function LineupPage({ params }: Props) {
  const { guildId } = await params;
  const guild = await getGuildWithCritics(guildId);
  if (!guild) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [view, talentLineup, standings, matchups] = await Promise.all([
    getLineup(guildId, user.id),
    getTalentLineup(guildId, user.id),
    getSeasonStandings(guildId, guild.season_year),
    getMatchupsForGuild(guildId, guild.season_year),
  ]);
  const myIdx = standings.standings.findIndex((r) => r.critic_id === user.id);
  const me = myIdx >= 0 ? standings.standings[myIdx] : null;
  // Trade offers waiting on me, and mine waiting on others (shown like ESPN's roster alerts).
  const { data: openTrades } = await supabase
    .from("trades")
    .select("proposer_id, recipient_id")
    .eq("guild_id", guildId)
    .eq("status", "proposed");
  const offersToMe = (openTrades ?? []).filter((t) => t.recipient_id === user.id).length;
  const myOffers = (openTrades ?? []).filter((t) => t.proposer_id === user.id).length;
  const { data: myMembership } = await supabase
    .from("guild_critics")
    .select("team_name")
    .eq("guild_id", guildId)
    .eq("critic_id", user.id)
    .maybeSingle();
  // Last finished and current matchup for the clubhouse header
  const mine = matchups.filter((m) => !m.is_bye && (m.critic_a_id === user.id || m.critic_b_id === user.id));
  const now = clockFor(guild.sim_date);
  const nowMonth = now.getUTCMonth() + 1;
  const currentMatch = mine.find((m) => m.month === nowMonth && !m.is_final);
  const lastMatch = [...mine].filter((m) => m.is_final).sort((a, b) => b.month - a.month)[0];
  const currentMonth = now.getUTCMonth() + 1;
  const order = seasonMonths().map((m) => m.month);
  const thisYear = now.getUTCFullYear();
  const pastMonths =
    guild.season_year < thisYear ? order : guild.season_year > thisYear ? [] : order.filter((m) => m < currentMonth);

  return (
    <div className="space-y-6">
      <header className="scoreboard relative overflow-hidden px-5 py-4 sm:px-6">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,#ff3347,transparent)] opacity-60" />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <p className="eyebrow text-[#ff3347]/80">My team</p>
            <TeamNameEditor guildId={guildId} teamName={myMembership?.team_name ?? null} fallback={me?.display_name ?? "My Team"} />
            {me && <p className="text-sm text-muted-foreground">{me.display_name} · {ordinal(myIdx + 1)} of {standings.standings.length}</p>}
          </div>
          {me && (
            <dl className="flex gap-5 text-center">
              {[
                ["Record", `${me.wins}-${me.losses}${me.ties ? `-${me.ties}` : ""}`],
                ["Rank", ordinal(myIdx + 1)],
                ["FlicksPoints", me.points_for.toFixed(1)],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="eyebrow text-[11px] text-muted-foreground">{k}</dt>
                  <dd className="num text-3xl text-[#f7f3ea]">{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        {(lastMatch || currentMatch) && (
          <div className="mt-4 flex flex-wrap gap-3 border-t border-white/8 pt-3 text-xs">
            {lastMatch && <MiniMatch label={`Last · ${MONTH_NAMES[lastMatch.month - 1]}`} m={lastMatch} me={user.id} guildId={guildId} />}
            {currentMatch && <MiniMatch label={`Now · ${MONTH_NAMES[currentMatch.month - 1]}`} m={currentMatch} me={user.id} guildId={guildId} />}
          </div>
        )}
      </header>
      {(offersToMe > 0 || myOffers > 0) && (
        <Link
          href={`/guilds/${guildId}/trades`}
          className="flex items-center justify-between rounded-lg border border-primary/40 bg-primary/5 px-4 py-3 text-sm hover:bg-primary/10"
        >
          <span>
            {offersToMe > 0 && <b>{offersToMe} trade offer{offersToMe === 1 ? "" : "s"} for you</b>}
            {offersToMe > 0 && myOffers > 0 && " · "}
            {myOffers > 0 && `${myOffers} of yours waiting for an answer`}
          </span>
          <span className="font-medium text-primary">Review →</span>
        </Link>
      )}
      <p className="text-sm text-muted-foreground">
        {view.autoFill
          ? "Each month's spots fill with your most anticipated movies, actor and director for that month. Swap anyone before their movie opens."
          : "Only starters score, so fill each month's spots before the movies open. Empty spots score nothing."}{" "}
        Fill an open spot from the <Link href={`/guilds/${guildId}/vault`} className="text-primary underline-offset-2 hover:underline">Vault</Link>, or trade for one: tap any critic in the <Link href={`/guilds/${guildId}`} className="text-primary underline-offset-2 hover:underline">standings</Link> to see their team.
      </p>
      {view.rosterCount === 0 ? (
        <EmptyState
          icon={Film}
          title="No movies yet"
          description="Your lineup fills in after the draft."
          action={
            <Link href={`/guilds/${guildId}/draft`} className="text-sm underline underline-offset-2">
              Go to the draft
            </Link>
          }
        />
      ) : (
        <>
          <LineupBoard guildId={guildId} view={view} talent={talentLineup.months} currentMonth={currentMonth} pastMonths={pastMonths} today={now.toISOString().slice(0, 10)} />
        </>
      )}
    </div>
  );
}
