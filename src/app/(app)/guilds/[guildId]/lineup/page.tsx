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
import { MiniPoster } from "@/components/gameplay/MiniPoster";
import { getTalentLineup } from "@/services/talent.service";
import { releaseMonth } from "@/utils/lineup";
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
    <Link href={`/guilds/${guildId}/matchups?month=${m.month}&m=${m.id}`} className="rounded-lg border px-3 py-2 hover:bg-accent/40">
      <p className="text-muted-foreground">{label}</p>
      <p className="text-base font-semibold tabular-nums">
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
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border p-4">
        <div className="space-y-1">
          <TeamNameEditor guildId={guildId} teamName={myMembership?.team_name ?? null} fallback={me?.display_name ?? "My Team"} />
          {me && (
            <p className="text-sm text-muted-foreground">
              {me.display_name} · {me.wins}–{me.losses}
              {me.ties ? `–${me.ties}` : ""} · {ordinal(myIdx + 1)} of {standings.standings.length} · {me.points_for.toFixed(1)} pts
            </p>
          )}
        </div>
        <div className="flex gap-3 text-xs">
          {lastMatch && <MiniMatch label={`Last (${MONTH_NAMES[lastMatch.month - 1]})`} m={lastMatch} me={user.id} guildId={guildId} />}
          {currentMatch && <MiniMatch label={`Now (${MONTH_NAMES[currentMatch.month - 1]})`} m={currentMatch} me={user.id} guildId={guildId} />}
        </div>
      </div>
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
        Want a movie from another team? Open <Link href={`/guilds/${guildId}/roster`} className="underline underline-offset-2">All Teams</Link> and tap Trade on their roster.{" "}
        {view.autoFill
          ? "Each month, your top movies from that month start (up to your starter limit), plus your actor and director slots. Make your picks before they hit theaters."
          : "Only movies you Start score, so tap Start on your picks each month (and on your actor and director). Spots left empty score nothing. Lineups lock when a movie hits theaters."}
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
          {talentLineup.roster.length > 0 && (
            <div className="rounded-xl border p-4">
              <p className="mb-2 text-sm font-semibold">My actors &amp; directors</p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {talentLineup.roster.map((t) => {
                  const upcoming = t.credits.filter((c) => releaseMonth(c.release_date, guild.season_year) !== null);
                  return (
                    <div key={t.person_id} className="flex items-center gap-3 rounded-lg bg-muted/30 p-2">
                      <MiniPoster src={t.profile_url} title={t.name} className="h-12 w-9 rounded-full" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {t.name} <span className="text-xs font-normal text-muted-foreground">{t.role === "actor" ? "Actor" : "Director"}</span>
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {upcoming.length
                            ? upcoming.map((c) => `${c.title} (${MONTH_NAMES[Number(c.release_date!.slice(5, 7)) - 1].slice(0, 3)})`).join(" · ")
                            : "No qualifying movies this season"}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <LineupBoard guildId={guildId} view={view} talent={talentLineup.months} currentMonth={currentMonth} pastMonths={pastMonths} today={now.toISOString().slice(0, 10)} />
        </>
      )}
    </div>
  );
}
