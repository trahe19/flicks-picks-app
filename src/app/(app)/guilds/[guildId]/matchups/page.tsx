import { clockFor } from "@/utils/clock";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MonthStrip, type MonthTile } from "@/components/matchup/MonthStrip";
import {
  ProjectedField,
  ProjectedLineups,
} from "@/components/matchup/ProjectedLineups";
import { seasonMonths, MONTH_NAMES } from "@/utils/season";
import { median } from "@/utils/schedule";
import Link from "next/link";
import { BoxScore } from "@/components/matchup/BoxScore";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/layout/EmptyState";
import { Trophy } from "lucide-react";
import { getGuildById } from "@/services/guild.service";
import {
  getMatchupByMonth,
  getMatchupsForGuild,
} from "@/services/matchup.service";

interface Props {
  params: Promise<{ guildId: string }>;
  searchParams: Promise<{ month?: string; m?: string }>;
}

export const metadata: Metadata = { title: "Matchups" };

export default async function MatchupsPage({ params, searchParams }: Props) {
  const { guildId } = await params;
  const { month: monthParam, m: matchupParam } = await searchParams;
  const guild = await getGuildById(guildId);
  if (!guild) notFound();
  const seasonYear = guild.season_year;

  const allMatchups = await getMatchupsForGuild(guildId, seasonYear);
  const scheduledMonths = new Set(allMatchups.map((m) => m.month));
  const thisMonth = clockFor(guild.sim_date).getUTCMonth() + 1;
  const parsed = monthParam ? parseInt(monthParam, 10) : NaN;
  const selectedMonth =
    parsed >= 1 && parsed <= 12
      ? parsed
      : scheduledMonths.has(thisMonth)
        ? thisMonth
        : (allMatchups[0]?.month ?? thisMonth);

  const matchups = await getMatchupByMonth(guildId, seasonYear, selectedMonth);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const games = matchups.filter((x) => !x.is_bye);
  const selected =
    games.find((x) => x.id === matchupParam) ??
    games.find(
      (x) => x.critic_a_id === user?.id || x.critic_b_id === user?.id,
    ) ??
    games[0];
  const name = (c: (typeof games)[number]["critic_a"]) =>
    c.team_name?.trim() || c.display_name;

  // One tile per month: who I face and how it went.
  const { data: members } = await supabase
    .from("guild_critics")
    .select("critic_id, team_name, profiles(display_name)")
    .eq("guild_id", guildId);
  const short = (id: string) => {
    const m = (members ?? []).find((x) => x.critic_id === id) as
      | { team_name: string | null; profiles: { display_name: string } | null }
      | undefined;
    const n = m?.team_name?.trim() || m?.profiles?.display_name || "?";
    return n.length > 10 ? n.split(" ")[0].slice(0, 10) : n;
  };
  const clock = clockFor(guild.sim_date);
  const nowMonth =
    clock.getUTCFullYear() === seasonYear
      ? clock.getUTCMonth() + 1
      : clock.getUTCFullYear() > seasonYear
        ? 13
        : 0;
  const tiles: MonthTile[] = seasonMonths()
    .filter((m) => scheduledMonths.has(m.month))
    .map(({ month }) => {
      const mine = allMatchups.find(
        (x) =>
          x.month === month &&
          (x.critic_a_id === user?.id || x.critic_b_id === user?.id),
      );
      if (!mine)
        return {
          month,
          opponent: null,
          result: null,
          score: null,
          live: false,
        };
      if (mine.is_bye) {
        const others = allMatchups
          .filter((x) => x.month === month && !x.is_bye)
          .flatMap((x) =>
            (x.matchup_scores ?? []).map((sc) => Number(sc.total_score)),
          );
        const field = median(others);
        const my = Number(
          mine.matchup_scores?.find((x) => x.critic_id === user?.id)
            ?.total_score ?? 0,
        );
        return {
          month,
          opponent: "Field",
          result: mine.is_final
            ? Math.abs(my - field) < 0.005
              ? "T"
              : my > field
                ? "W"
                : "L"
            : null,
          score: mine.is_final
            ? `${Math.round(my)}-${Math.round(field)}`
            : null,
          live: !mine.is_final && month === nowMonth,
        };
      }
      const opp =
        mine.critic_a_id === user?.id ? mine.critic_b_id : mine.critic_a_id;
      const sc = (id: string | null) =>
        Number(
          mine.matchup_scores?.find((x) => x.critic_id === id)?.total_score ??
            0,
        );
      const a = sc(user?.id ?? null);
      const b = sc(opp);
      return {
        month,
        opponent: opp ? short(opp) : null,
        result: mine.is_final ? (a > b ? "W" : a < b ? "L" : "T") : null,
        score: mine.is_final ? `${Math.round(a)}-${Math.round(b)}` : null,
        live: !mine.is_final && month === nowMonth,
      };
    });
  // Not scoring yet (a month still ahead): show each side's current starters with projections.
  const unscored =
    !!selected &&
    !(
      Array.isArray(selected.score_a?.breakdown) &&
      selected.score_a.breakdown.length
    ) &&
    !(
      Array.isArray(selected.score_b?.breakdown) &&
      selected.score_b.breakdown.length
    );
  const notStarted =
    !!selected && !selected.is_final && (selectedMonth > nowMonth || unscored);
  const asAnticipated =
    guild.is_simulation === true ||
    clock.toISOString().slice(0, 10) < new Date().toISOString().slice(0, 10);
  const byes = matchups
    .filter((x) => x.is_bye)
    .sort(
      (x, y) =>
        Number(y.critic_a_id === user?.id) - Number(x.critic_a_id === user?.id),
    );
  const myBye = byes.some((x) => x.critic_a_id === user?.id);

  const byesBlock = (
    <>
      {byes.map((b) => {
        const byeUnscored =
          !b.is_final &&
          (selectedMonth > nowMonth ||
            !(
              Array.isArray(b.score_a?.breakdown) && b.score_a.breakdown.length
            ));
        if (byeUnscored) {
          return (
            <div key={b.id} className="space-y-2">
              <p className="eyebrow text-[#ff3347]/80">Playing the Field</p>
              <p className="text-xs text-muted-foreground">
                {name(b.critic_a)} has no opponent in{" "}
                {MONTH_NAMES[selectedMonth - 1]}, so they play the guild&apos;s
                median score. Beat it for a win. Here&apos;s the projection from
                everyone&apos;s starters right now.
              </p>
              <ProjectedField
                critic={b.critic_a}
                others={games.flatMap((g) => [g.critic_a, g.critic_b])}
                month={selectedMonth}
                guildId={guildId}
                asAnticipated={asAnticipated}
              />
            </div>
          );
        }
        const field = median(
          games.flatMap((g) =>
            [g.score_a, g.score_b]
              .filter(Boolean)
              .map((sc) => Number(sc!.total_score)),
          ),
        );
        const my = Number(b.score_a?.total_score ?? 0);
        return (
          <div
            key={b.id}
            className="scoreboard flex flex-wrap items-center justify-between gap-4 px-5 py-4"
          >
            <div className="min-w-0">
              <p className="eyebrow text-[#ff3347]/80">Playing the Field</p>
              <p className="truncate font-semibold">{name(b.critic_a)}</p>
              <p className="text-xs text-muted-foreground">
                No opponent this month, so they play the guild&apos;s median
                score. Beat it for a win.
              </p>
            </div>
            <div className="flex items-center gap-4 text-center">
              <div>
                <p className="num text-3xl text-[#f7f3ea]">{my.toFixed(1)}</p>
                <p className="eyebrow text-[11px] text-muted-foreground">
                  {name(b.critic_a).split(" ")[0]}
                </p>
              </div>
              <span className="num text-xl text-primary">VS</span>
              <div>
                <p className="num text-3xl text-[#f7f3ea]">
                  {field.toFixed(1)}
                </p>
                <p className="eyebrow text-[11px] text-muted-foreground">
                  The Field
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-3">
        <h1 className="display-title text-3xl sm:text-4xl">Matchups</h1>
        <p className="eyebrow text-[#ff3347]/80">
          {MONTH_NAMES[selectedMonth - 1]}
        </p>
      </div>

      {tiles.length > 1 && (
        <MonthStrip
          tiles={tiles}
          selected={selectedMonth}
          basePath={`/guilds/${guildId}/matchups`}
        />
      )}

      {games.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="No matchups this month"
          description={
            allMatchups.length === 0
              ? "The schedule is created automatically when your guild finishes its draft."
              : "Your guild's season doesn't include this month."
          }
        />
      ) : (
        <div className="space-y-6">
          {myBye && byesBlock}
          {games.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {games.map((g) => (
                <Link
                  key={g.id}
                  href={`/guilds/${guildId}/matchups?month=${selectedMonth}&m=${g.id}`}
                  className={cn(
                    "ticket min-w-44 shrink-0 rounded-lg border px-3 py-2 text-xs",
                    g.id === selected?.id
                      ? "border-primary bg-primary/10"
                      : "border-white/10 hover:border-white/30",
                  )}
                >
                  {[
                    ["a", g.critic_a, g.score_a],
                    ["b", g.critic_b, g.score_b],
                  ].map(([k, c, sc]) => (
                    <div
                      key={k as string}
                      className="flex justify-between gap-2"
                    >
                      <span className="truncate">
                        {name(c as (typeof games)[number]["critic_a"])}
                      </span>
                      <span className="num text-sm">
                        {Number(
                          (sc as { total_score: number } | null)?.total_score ??
                            0,
                        ).toFixed(1)}
                      </span>
                    </div>
                  ))}
                </Link>
              ))}
            </div>
          )}
          {selected && notStarted && (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                {MONTH_NAMES[selectedMonth - 1]} hasn&apos;t started.
                Here&apos;s who each team has starting right now and what
                they&apos;re projected to score. Lineups can change until each
                movie opens.
              </p>
              <ProjectedLineups
                matchup={selected}
                guildId={guildId}
                asAnticipated={asAnticipated}
              />
            </div>
          )}
          {selected && !notStarted && (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                {selected.is_final
                  ? "Final"
                  : "Live: updates daily. Profit counts once each movie's 4 weeks are final. A movie with no box office reported yet can't score below 0."}
              </p>
              <BoxScore
                matchup={selected}
                today={clock.toISOString().slice(0, 10)}
                asAnticipated={asAnticipated}
              />
            </div>
          )}
          {!myBye && byesBlock}
        </div>
      )}
    </div>
  );
}
