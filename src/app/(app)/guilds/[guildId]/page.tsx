import { clockFor } from "@/utils/clock";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { NextStepCard } from "@/components/guild/NextStepCard";
import { NextSeason } from "@/components/guild/NextSeason";
import { seasonComplete } from "@/services/dynasty.service";
import { createAdminClient } from "@/lib/supabase/admin";
import { PracticeBotsCard } from "@/components/guild/PracticeBotsCard";
import { ShareInvite } from "@/components/guild/ShareInvite";
import { OwnerNote } from "@/components/guild/OwnerNote";
import { ActivityFeed } from "@/components/guild/ActivityFeed";
import { MiniPoster, formatRelease } from "@/components/gameplay/MiniPoster";
import { StandingsTable } from "@/components/matchup/StandingsTable";
import { SchedulePreview } from "@/components/matchup/SchedulePreview";
import { HowToWin } from "@/components/guild/HowToWin";
import { getGuildWithCritics } from "@/services/guild.service";
import { getDraftByGuild } from "@/services/draft/draft.service";
import { getSeasonStandings, getMatchupByMonth, getMatchupsForGuild } from "@/services/matchup.service";
import { getProfilesByIds } from "@/services/auth.service";
import { getLineup } from "@/services/lineup.service";
import { getActivity } from "@/services/activity.service";
import { createClient } from "@/lib/supabase/server";
import { USE_MOCK, MOCK_USER_ID } from "@/lib/flags";
import { MONTH_NAMES } from "@/utils/season";
import { talentRounds } from "@/utils/talent";
import { draftTalentPicks } from "@/services/dynasty.service";
import type { MatchupWithScores } from "@/types";

interface Props {
  params: Promise<{ guildId: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { guildId } = await params;
  const guild = await getGuildWithCritics(guildId);
  return { title: guild?.name ?? "Guild" };
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

const nameOf = (c: MatchupWithScores["critic_a"]) => c.team_name?.trim() || c.display_name;

export default async function GuildPage({ params }: Props) {
  const { guildId } = await params;

  let currentUserId: string | null = null;
  if (USE_MOCK) {
    currentUserId = MOCK_USER_ID;
  } else {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    currentUserId = user?.id ?? null;
  }

  const guild = await getGuildWithCritics(guildId);
  if (!guild) notFound();
  const [draft, standings, activity, allMatchups] = await Promise.all([
    getDraftByGuild(guildId, guild.season_year),
    getSeasonStandings(guildId, guild.season_year),
    USE_MOCK ? Promise.resolve([]) : getActivity(guildId),
    getMatchupsForGuild(guildId, guild.season_year),
  ]);

  const isOwner = guild.owner_id === currentUserId;
  const drafted = draft?.status === "completed";
  const draftStarted = draft?.status === "active" || drafted;
  // Once the playoffs are final, the commissioner can open the next season.
  const complete = drafted ? await seasonComplete(createAdminClient(), guildId, guild.season_year) : false;
  const criticProfiles = await getProfilesByIds(guild.critics.map((c) => c.critic_id));
  const botCount = criticProfiles.filter((p) => p.is_bot).length;
  const invite = {
    code: guild.invite_code,
    guildName: guild.name,
    inviterName: criticProfiles.find((p) => p.id === currentUserId)?.display_name ?? null,
    season: guild.season_year,
    practice: !!guild.is_simulation,
  };

  // This month's scoreboard (or the nearest scheduled month).
  const clock = clockFor(guild.sim_date);
  const thisMonth = clock.getUTCMonth() + 1;
  const months = [...new Set(allMatchups.map((m) => m.month))].sort((a, b) => a - b);
  const boardMonth = months.includes(thisMonth) ? thisMonth : months.find((m) => m > thisMonth) ?? months[months.length - 1];
  const scoreboard = boardMonth ? (await getMatchupByMonth(guildId, guild.season_year, boardMonth)).filter((m) => !m.is_bye) : [];

  // My team card
  const myIdx = standings.standings.findIndex((r) => r.critic_id === currentUserId);
  const me = myIdx >= 0 ? standings.standings[myIdx] : null;
  const today = clock.toISOString().slice(0, 10);
  const upcoming =
    drafted && currentUserId && !USE_MOCK
      ? (await getLineup(guildId, currentUserId)).months
          .flatMap((m) => m.entries)
          .filter((e) => e.movie.release_date && e.movie.release_date >= today)
          .sort((a, b) => (a.movie.release_date ?? "").localeCompare(b.movie.release_date ?? ""))
          .slice(0, 4)
      : [];

  return (
    <div className="space-y-6">

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {!drafted && (
            <NextStepCard
              guildId={guildId}
              isOwner={isOwner}
              criticCount={guild.critics.length}
              invite={invite}
              draft={draft}
              seasonYear={guild.season_year}
              benchSize={guild.bench_size ?? undefined}
              talentPicks={guild.dynasty ? (await draftTalentPicks(createAdminClient(), guild, guild.season_year).then((t) => t.actor + t.director)) : talentRounds(guild)}
              today={clock.toISOString()}
            />
          )}

          <HowToWin scoringConfig={guild.scoring_config} talentOn={guild.talent_enabled !== false} maxStarters={guild.max_starters_per_month ?? 2} defaultOpen={!drafted} />

          {!drafted && currentUserId && (
            <SchedulePreview guildId={guildId} seasonYear={guild.season_year} simDate={guild.sim_date ?? null} isSimulation={guild.is_simulation === true} viewerId={currentUserId} />
          )}

          {complete && <NextSeason guildId={guildId} season={guild.season_year} dynasty={!!guild.dynasty} isOwner={isOwner} />}

          <OwnerNote guildId={guildId} note={guild.owner_note ?? null} isOwner={isOwner} />

          {scoreboard.length > 0 && (
            <section>
              <div className="flex items-center justify-between pb-2">
                <p className="eyebrow text-muted-foreground">{MONTH_NAMES[boardMonth! - 1]} scoreboard</p>
                <Link href={`/guilds/${guildId}/matchups`} className="text-xs text-primary hover:underline">
                  Full matchups
                </Link>
              </div>
              <div className="divide-y divide-white/8 border-y border-white/8">
                {scoreboard.map((m) => {
                  const a = Number(m.score_a?.total_score ?? 0);
                  const b = Number(m.score_b?.total_score ?? 0);
                  return (
                    <Link
                      key={m.id}
                      href={`/guilds/${guildId}/matchups?month=${m.month}`}
                      className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-2.5 text-sm hover:bg-accent/30"
                    >
                      <span className={`truncate ${a >= b ? "font-semibold" : "text-muted-foreground"}`}>{nameOf(m.critic_a)}</span>
                      <span className="tabular-nums">
                        {a.toFixed(1)} <span className="text-muted-foreground">–</span> {b.toFixed(1)}
                      </span>
                      <span className={`truncate text-right ${b > a ? "font-semibold" : "text-muted-foreground"}`}>{nameOf(m.critic_b)}</span>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <p className="eyebrow text-muted-foreground">Standings</p>
              <p className="text-xs text-muted-foreground">Tap a team to see its lineup</p>
            </div>
            <StandingsTable standings={standings} guildId={guildId} viewerId={currentUserId ?? null} />
            <div className="flex gap-4 pt-1 text-xs">
              <Link href={`/guilds/${guildId}/trades`} className="text-primary hover:underline">Trades</Link>
              <Link href={`/guilds/${guildId}/history`} className="text-primary hover:underline">Guild history</Link>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          {me && drafted && (
            <section className="space-y-3">
                <div>
                  <p className="eyebrow text-muted-foreground">My team</p>
                  <p className="text-lg font-bold">{me.team_name?.trim() || me.display_name}</p>
                  <p className="text-sm text-muted-foreground">
                    {me.wins}–{me.losses}
                    {me.ties ? `–${me.ties}` : ""} · {ordinal(myIdx + 1)} of {standings.standings.length} · {me.points_for.toFixed(1)} pts
                  </p>
                </div>
                {upcoming.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs text-muted-foreground">Coming up</p>
                    {upcoming.map((e) => (
                      <div key={e.movie.id} className="flex items-center gap-2.5">
                        <MiniPoster src={e.movie.poster_url} title={e.movie.title} className="h-10 w-7" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm">{e.movie.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatRelease(e.movie.release_date)} · {e.starting ? "Starting" : "Bench"}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <Link href={`/guilds/${guildId}/lineup`} className="flex items-center text-sm text-primary hover:underline">
                  Set lineup <ArrowRight className="ml-1 size-3.5" />
                </Link>
            </section>
          )}

          {!draftStarted && isOwner && (
            <PracticeBotsCard guildId={guildId} botCount={botCount} criticCount={guild.critics.length} />
          )}
          {!draftStarted && guild.critics.length >= 2 && (
            <section className="space-y-3 border-t border-white/8 pt-4">
              <p className="eyebrow text-muted-foreground">Invite more critics</p>
              <ShareInvite invite={invite} />
            </section>
          )}

          <section className="space-y-2 border-t border-white/8 pt-4">
            <p className="eyebrow text-muted-foreground">Recent activity</p>
            <ActivityFeed items={activity} />
          </section>
        </div>
      </div>
    </div>
  );
}
