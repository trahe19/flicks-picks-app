/**
 * Playoffs — awards season (January–March). The bracket format lives in utils/playoffs.ts.
 *
 *  • Globes round: Golden Globe nominations and wins, plus Oscar nominations.
 *  • Awards Night (the Flicks Cup final, and the Razzie): Oscar nominations and wins.
 *  • Movie awards: full points to the movie's owner (if it started in its release month),
 *    plus a talent share to whoever owns its lead, co-lead or director.
 *  • Person awards (acting, directing): full points to the person's owner, and a share to
 *    the movie's owner.
 *  • Admins enter nominations and winners in award_results. Seasons without any entries
 *    fall back to the old per-movie award counts (movie_awards).
 * SERVER-ONLY.
 */
import { median } from "@/utils/schedule";
import { createAdminClient } from "@/lib/supabase/admin";
import { simGuildIds } from "@/services/clock.service";
import { notify } from "@/services/notifications.service";
import { effectiveStarters, DEFAULT_MAX_STARTERS, todayUtc } from "@/utils/lineup";
import { seasonMonths } from "@/utils/season";
import { semifinalPoints, finalPoints, type AwardCounts } from "@/utils/scoring-rules";
import { talentShare, SCORING_BILLING_MAX } from "@/utils/talent";
import {
  awardValue,
  bracketPlan,
  pickLoser,
  pickWinner,
  PERSON_AWARD_MOVIE_SHARE,
  type AwardShow,
  type AwardTier,
  type PlayoffRound,
} from "@/utils/playoffs";
import type { PlayoffMatchupRow } from "@/types/database";

type Admin = ReturnType<typeof createAdminClient>;

/** Known awards dates by season; others fall back to typical dates. */
const AWARDS_DATES: Record<number, { nominations: string; oscars: string }> = {
  // Season → that awards season's Oscar nominations announcement and ceremony.
  2015: { nominations: "2016-01-14", oscars: "2016-02-28" },
  2016: { nominations: "2017-01-24", oscars: "2017-02-26" },
  2017: { nominations: "2018-01-23", oscars: "2018-03-04" },
  2018: { nominations: "2019-01-22", oscars: "2019-02-24" },
  2019: { nominations: "2020-01-13", oscars: "2020-02-09" },
  2020: { nominations: "2021-03-15", oscars: "2021-04-25" },
  2021: { nominations: "2022-02-08", oscars: "2022-03-27" },
  2022: { nominations: "2023-01-24", oscars: "2023-03-12" },
  2023: { nominations: "2024-01-23", oscars: "2024-03-10" },
  2024: { nominations: "2025-01-23", oscars: "2025-03-02" },
  2025: { nominations: "2026-01-22", oscars: "2026-03-15" },
  2026: { nominations: "2027-01-21", oscars: "2027-03-14" },
};

export function awardsDates(season: number) {
  return AWARDS_DATES[season] ?? { nominations: `${season + 1}-01-25`, oscars: `${season + 1}-03-15` };
}

/** Days after each announcement before results lock (lets data and admin fixes catch up). */
export const RESULT_GRACE_DAYS = 2;

function plusDays(date: string, days: number): string {
  return new Date(new Date(`${date}T00:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

interface Standing {
  critic_id: string;
  wins: number;
  losses: number;
  points: number;
}

export async function regularStandings(admin: Admin, guildId: string, season: number) {
  const [{ data: members }, { data: matchups }] = await Promise.all([
    admin.from("guild_critics").select("critic_id").eq("guild_id", guildId),
    admin
      .from("matchups")
      .select("month, critic_a_id, critic_b_id, winner_id, is_final, is_bye, matchup_scores(critic_id, total_score)")
      .eq("guild_id", guildId)
      .eq("season_year", season),
  ]);
  type M = {
    month: number;
    critic_a_id: string;
    critic_b_id: string;
    winner_id: string | null;
    is_final: boolean;
    is_bye: boolean;
    matchup_scores: Array<{ critic_id: string; total_score: number }>;
  };
  const rows = (matchups ?? []) as unknown as M[];
  const map = new Map<string, Standing>((members ?? []).map((m) => [m.critic_id, { critic_id: m.critic_id, wins: 0, losses: 0, points: 0 }]));
  // Playing the Field: a win or loss against the median of that month's head-to-head scores.
  const fieldOf = (month: number) =>
    median(rows.filter((x) => x.month === month && !x.is_bye).flatMap((x) => (x.matchup_scores ?? []).map((sc) => Number(sc.total_score))));
  for (const m of rows) {
    if (m.is_bye) {
      const st = map.get(m.critic_a_id);
      const mine = m.matchup_scores?.find((sc) => sc.critic_id === m.critic_a_id);
      if (!st || !mine) continue;
      st.points += Number(mine.total_score);
      if (m.is_final) {
        const field = fieldOf(m.month);
        if (Number(mine.total_score) > field + 0.005) st.wins++;
        else if (Number(mine.total_score) < field - 0.005) st.losses++;
      }
      continue;
    }
    for (const s of m.matchup_scores ?? []) {
      const st = map.get(s.critic_id);
      if (st) st.points += Number(s.total_score);
    }
    if (m.is_final && m.winner_id) {
      for (const id of [m.critic_a_id, m.critic_b_id]) {
        const st = map.get(id);
        if (!st) continue;
        if (id === m.winner_id) st.wins++;
        else st.losses++;
      }
    }
  }
  const allFinal = rows.length > 0 && rows.every((m) => m.is_final);
  const standings = [...map.values()].sort((a, b) => b.wins - a.wins || a.losses - b.losses || b.points - a.points);
  return { standings, allFinal };
}

interface GuildPlayoffSettings {
  maxStarters: number;
  autoFill: boolean;
}

async function settingsFor(admin: Admin, guildId: string): Promise<GuildPlayoffSettings & { razzie: boolean; name: string }> {
  const { data } = await admin.from("guilds").select("name, max_starters_per_month, auto_fill, razzie_enabled").eq("id", guildId).single();
  return {
    name: data?.name ?? "your guild",
    maxStarters: data?.max_starters_per_month ?? DEFAULT_MAX_STARTERS,
    autoFill: data?.auto_fill ?? true,
    razzie: data?.razzie_enabled ?? true,
  };
}

/** Movies (ids) on a critic's roster that started in their release month. */
async function eligibleMovies(admin: Admin, guildId: string, season: number, criticId: string, s: GuildPlayoffSettings): Promise<string[]> {
  const { data } = await admin
    .from("rosters")
    .select("roster_movies(movie_id, is_starter, movies(release_date, popularity))")
    .eq("guild_id", guildId)
    .eq("critic_id", criticId)
    .eq("season_year", season)
    .maybeSingle();
  type R = { roster_movies: Array<{ movie_id: string; is_starter: boolean | null; movies: { release_date: string | null; popularity: number | null } | null }> };
  const lineup = ((data as unknown as R | null)?.roster_movies ?? [])
    .filter((rm) => rm.movies)
    .map((rm) => ({ movie_id: rm.movie_id, release_date: rm.movies!.release_date, popularity: rm.movies!.popularity, is_starter: rm.is_starter }));
  const ids = new Set<string>();
  for (const { month } of seasonMonths()) effectiveStarters(lineup, month, s.maxStarters, season, s.autoFill).forEach((id) => ids.add(id));
  return [...ids];
}

/** One scoring line on a playoff card: a movie or a person and why it scored. */
export interface ScoreLine {
  key: string;
  title: string;
  image: string | null;
  notes: string[];
  points: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Each critic's score (and the lines behind it) for one playoff round. */
async function roundScores(
  admin: Admin,
  guildId: string,
  season: number,
  criticIds: string[],
  round: PlayoffRound,
  s: GuildPlayoffSettings
): Promise<Map<string, { score: number; lines: ScoreLine[] }>> {
  const out = new Map(criticIds.map((id) => [id, { score: 0, lines: [] as ScoreLine[] }]));
  const movieOwner = new Map<string, string>();
  const eligible = await Promise.all(criticIds.map((c) => eligibleMovies(admin, guildId, season, c, s)));
  criticIds.forEach((c, i) => eligible[i].forEach((m) => movieOwner.set(m, c)));

  const add = (critic: string | undefined, key: string, title: string, image: string | null, note: string, pts: number) => {
    if (!critic || pts <= 0) return;
    const o = out.get(critic)!;
    let line = o.lines.find((l) => l.key === key);
    if (!line) {
      line = { key, title, image, notes: [], points: 0 };
      o.lines.push(line);
    }
    line.notes.push(note);
    line.points = r2(line.points + pts);
    o.score = r2(o.score + pts);
  };

  const { data: results } = await admin.from("award_results").select("*").eq("season_year", season);
  const counted = (results ?? []).filter((r) => awardValue(r.show as AwardShow, r.tier as AwardTier, r.won, round) > 0);

  if (!(results ?? []).length) {
    // Legacy: per-movie award counts.
    const ids = [...movieOwner.keys()];
    if (!ids.length) return out;
    const [{ data: awards }, { data: movies }] = await Promise.all([
      admin.from("movie_awards").select("*").in("movie_id", ids),
      admin.from("movies").select("id, title, poster_url").in("id", ids),
    ]);
    const pts = round === "semifinal" ? semifinalPoints : finalPoints;
    for (const a of (awards ?? []) as Array<AwardCounts & { movie_id: string }>) {
      const m = (movies ?? []).find((x) => x.id === a.movie_id);
      const note =
        round === "semifinal"
          ? `${a.globe_wins} Globe win${a.globe_wins === 1 ? "" : "s"} · ${a.oscar_nominations} Oscar nom${a.oscar_nominations === 1 ? "" : "s"}`
          : `${a.oscar_wins} Oscar${a.oscar_wins === 1 ? "" : "s"}${a.best_picture_win ? " · Best Picture" : ""}`;
      add(movieOwner.get(a.movie_id), `m:${a.movie_id}`, m?.title ?? "Movie", m?.poster_url ?? null, note, pts(a));
    }
    return out;
  }
  if (!counted.length) return out;

  // Talent on these critics' rosters (any actor or director they own counts in awards season).
  const { data: rosters } = await admin
    .from("rosters")
    .select("critic_id, roster_people(person_id)")
    .eq("guild_id", guildId)
    .eq("season_year", season)
    .in("critic_id", criticIds);
  const personOwner = new Map<string, string>();
  for (const r of (rosters ?? []) as unknown as Array<{ critic_id: string; roster_people: Array<{ person_id: string }> }>) {
    for (const p of r.roster_people ?? []) personOwner.set(p.person_id, r.critic_id);
  }

  const movieIds = [...new Set(counted.map((r) => r.movie_id))];
  const movieAwardIds = [...new Set(counted.filter((r) => !r.person_id).map((r) => r.movie_id))];
  const [{ data: movies }, { data: credits }] = await Promise.all([
    admin.from("movies").select("id, title, poster_url").in("id", movieIds),
    movieAwardIds.length && personOwner.size
      ? admin.from("movie_credits").select("movie_id, person_id, role, billing").in("movie_id", movieAwardIds).lte("billing", SCORING_BILLING_MAX)
      : Promise.resolve({ data: [] as Array<{ movie_id: string; person_id: string; role: "actor" | "director"; billing: number }> }),
  ]);
  type Credit = { movie_id: string; person_id: string; role: "actor" | "director"; billing: number };
  const ownedCredits = ((credits ?? []) as Credit[]).filter((c) => personOwner.has(c.person_id));
  const personIds = [...new Set([...counted.map((r) => r.person_id).filter((x): x is string => !!x), ...ownedCredits.map((c) => c.person_id)])];
  const { data: people } = personIds.length
    ? await admin.from("people").select("id, name, profile_url").in("id", personIds)
    : { data: [] as Array<{ id: string; name: string; profile_url: string | null }> };
  const movie = (id: string) => (movies ?? []).find((m) => m.id === id);
  const person = (id: string) => (people ?? []).find((p) => p.id === id);

  for (const r of counted) {
    const v = awardValue(r.show as AwardShow, r.tier as AwardTier, r.won, round);
    // The Globes round comes before awards night, so Oscars only show (and count) as nominations there.
    const showWin = r.won && !(round === "semifinal" && r.show === "oscars");
    const label = `${r.show === "oscars" ? "Oscar" : "Globe"} ${showWin ? "win" : "nom"}: ${r.category}`;
    const m = movie(r.movie_id);
    const mTitle = m?.title ?? "Movie";
    if (r.person_id) {
      const p = person(r.person_id);
      add(personOwner.get(r.person_id), `p:${r.person_id}`, p?.name ?? "Talent", p?.profile_url ?? null, `${label} (${mTitle})`, v);
      add(movieOwner.get(r.movie_id), `m:${r.movie_id}`, mTitle, m?.poster_url ?? null, `${label} (${p?.name ?? "talent"})`, v * PERSON_AWARD_MOVIE_SHARE);
    } else {
      add(movieOwner.get(r.movie_id), `m:${r.movie_id}`, mTitle, m?.poster_url ?? null, label, v);
      for (const c of ownedCredits.filter((x) => x.movie_id === r.movie_id)) {
        const share = talentShare(c.role, c.billing);
        const p = person(c.person_id);
        add(personOwner.get(c.person_id), `p:${c.person_id}`, p?.name ?? "Talent", p?.profile_url ?? null, `${label} (${mTitle})`, v * share);
      }
    }
  }
  for (const o of out.values()) o.lines.sort((a, b) => b.points - a.points);
  return out;
}

function seatsOf(m: PlayoffMatchupRow): Array<{ id: string; seed: number }> {
  const seats: Array<{ id: string; seed: number }> = [{ id: m.critic_a_id, seed: m.seed_a }];
  if (m.critic_b_id) seats.push({ id: m.critic_b_id, seed: m.seed_b ?? 99 });
  if (m.critic_c_id) seats.push({ id: m.critic_c_id, seed: m.seed_c ?? 99 });
  return seats;
}

/** Creates brackets, scores open playoff matchups and advances winners. Call daily. */
export async function runPlayoffs(now: Date = new Date(), guildId?: string): Promise<{ created: number; scored: number }> {
  const admin = createAdminClient();
  // One guild (the simulator), or every real guild (the nightly job).
  const sims = await simGuildIds(admin);
  const inScope = (id: string) => (guildId ? id === guildId : !sims.has(id));
  let created = 0;
  let scored = 0;

  // 1. Create brackets for guild seasons whose regular season is fully final.
  const { data: seasons } = await admin.from("matchups").select("guild_id, season_year");
  const keys = [...new Set((seasons ?? []).filter((m) => inScope(m.guild_id)).map((m) => `${m.guild_id}|${m.season_year}`))];
  for (const k of keys) {
    const [gid, s] = k.split("|");
    const season = Number(s);
    const { count } = await admin.from("playoff_matchups").select("id", { count: "exact", head: true }).eq("guild_id", gid).eq("season_year", season);
    if ((count ?? 0) > 0) continue;
    const { standings, allFinal } = await regularStandings(admin, gid, season);
    if (!allFinal) continue;
    const settings = await settingsFor(admin, gid);
    const plan = bracketPlan(standings.length, settings.razzie);
    if (!plan) continue;
    const at = (seed: number) => standings[seed - 1].critic_id;
    const base = { guild_id: gid, season_year: season, slot: 1 };
    const rows = [];
    if (plan.semifinal) {
      const [x, y] = plan.semifinal;
      rows.push({ ...base, round: "semifinal" as const, critic_a_id: at(x), critic_b_id: at(y), seed_a: x, seed_b: y });
    }
    const [f1, f2] = plan.finalSeeds;
    rows.push({ ...base, round: "final" as const, critic_a_id: at(f1), seed_a: f1, critic_b_id: f2 ? at(f2) : null, seed_b: f2 ?? null });
    if (plan.razzie) {
      const [x, y] = plan.razzie;
      rows.push({ ...base, round: "razzie" as const, critic_a_id: at(x), critic_b_id: at(y), seed_a: x, seed_b: y });
    }
    await admin.from("playoff_matchups").insert(rows);
    created++;
  }

  // 2. Score open matchups (Globes round first so its winner can move on in the same run).
  const today = todayUtc(now);
  for (const round of ["semifinal", "final", "razzie"] as const) {
    const { data: open } = await admin.from("playoff_matchups").select("*").eq("round", round).eq("is_final", false);
    for (const m of ((open ?? []) as PlayoffMatchupRow[]).filter((x) => inScope(x.guild_id))) {
      if (round === "final") {
        // Wait for the Globes round to finish and fill the open seat.
        const { data: semi } = await admin
          .from("playoff_matchups")
          .select("is_final")
          .eq("guild_id", m.guild_id)
          .eq("season_year", m.season_year)
          .eq("round", "semifinal")
          .maybeSingle();
        if (semi && !semi.is_final) continue;
      }
      const seats = seatsOf(m);
      if (seats.length < 2) continue;
      const settings = await settingsFor(admin, m.guild_id);
      const scores = await roundScores(admin, m.guild_id, m.season_year, seats.map((x) => x.id), round, settings);
      const sides = seats.map((x) => ({ ...x, score: scores.get(x.id)?.score ?? 0 }));
      const dates = awardsDates(m.season_year);
      const done = today >= plusDays(round === "semifinal" ? dates.nominations : dates.oscars, RESULT_GRACE_DAYS);
      const winner = round === "razzie" ? sides.find((x) => x.id !== pickLoser(sides))!.id : pickWinner(sides);
      await admin
        .from("playoff_matchups")
        .update({
          score_a: sides[0].score,
          score_b: sides[1]?.score ?? null,
          score_c: sides[2]?.score ?? null,
          ...(done ? { is_final: true, winner_id: winner } : {}),
        })
        .eq("id", m.id);
      scored++;
      if (done) await announce(admin, m, round, sides, winner, settings.name);
    }

    if (round === "semifinal") {
      // Advance: the Globes winner takes the open Awards Night seat.
      const { data: semis } = await admin.from("playoff_matchups").select("*").eq("round", "semifinal").eq("is_final", true);
      for (const sm of ((semis ?? []) as PlayoffMatchupRow[]).filter((x) => inScope(x.guild_id) && x.winner_id)) {
        const { data: fin } = await admin
          .from("playoff_matchups")
          .select("*")
          .eq("guild_id", sm.guild_id)
          .eq("season_year", sm.season_year)
          .eq("round", "final")
          .maybeSingle();
        const f = fin as PlayoffMatchupRow | null;
        if (!f || [f.critic_a_id, f.critic_b_id, f.critic_c_id].includes(sm.winner_id)) continue;
        const seed = sm.winner_id === sm.critic_a_id ? sm.seed_a : sm.seed_b;
        const patch = f.critic_b_id ? { critic_c_id: sm.winner_id, seed_c: seed } : { critic_b_id: sm.winner_id, seed_b: seed };
        await admin.from("playoff_matchups").update(patch).eq("id", f.id);
      }
    }
  }
  return { created, scored };
}

async function announce(
  admin: Admin,
  m: PlayoffMatchupRow,
  round: PlayoffRound,
  sides: Array<{ id: string }>,
  winner: string,
  guildName: string
) {
  const href = `/guilds/${m.guild_id}/playoffs`;
  const key = `playoff:${m.id}`;
  if (round === "final") {
    await notify(
      sides.map((x) =>
        x.id === winner
          ? { userId: x.id, kind: "playoffs", title: `You won the ${m.season_year} Flicks Cup!`, body: `Champion of ${guildName}. It's in your trophy case.`, href, dedupeKey: key }
          : { userId: x.id, kind: "playoffs", title: `The ${m.season_year} Flicks Cup is decided`, body: `See how Awards Night played out in ${guildName}.`, href, dedupeKey: key }
      ),
      admin
    );
  } else if (round === "razzie") {
    const loser = sides.find((x) => x.id !== winner);
    if (loser) await notify({ userId: loser.id, kind: "playoffs", title: "You took home the Razzie", body: `Better luck next season in ${guildName}.`, href, dedupeKey: key }, admin);
  } else {
    await notify(
      sides.map((x) => ({
        userId: x.id,
        kind: "playoffs",
        title: x.id === winner ? "You're on to Awards Night!" : "Your Globes round is over",
        body: x.id === winner ? `You won the Globes round in ${guildName}.` : `Thanks for a great season in ${guildName}.`,
        href,
        dedupeKey: key,
      })),
      admin
    );
  }
}

export interface PlayoffSide {
  critic_id: string;
  name: string;
  seed: number;
  score: number | null;
  lines: ScoreLine[];
}

export interface PlayoffMatchupView {
  id: string;
  round: PlayoffRound;
  is_final: boolean;
  winner_id: string | null;
  sides: PlayoffSide[];
  /** Seats still waiting on the Globes round. */
  waiting: number;
}

export interface PlayoffView {
  matchups: PlayoffMatchupView[];
  dates: { nominations: string; oscars: string };
  standings: Array<Standing & { name: string }>;
  regularSeasonOver: boolean;
  critics: number;
  razzie: boolean;
}

export async function getPlayoffs(guildId: string): Promise<PlayoffView> {
  const admin = createAdminClient();
  const { data: guild } = await admin.from("guilds").select("season_year").eq("id", guildId).single();
  const season = guild?.season_year ?? new Date().getUTCFullYear();
  const [{ data: rows }, { standings, allFinal }, { data: profiles }, settings] = await Promise.all([
    admin.from("playoff_matchups").select("*").eq("guild_id", guildId).eq("season_year", season),
    regularStandings(admin, guildId, season),
    admin.from("guild_critics").select("critic_id, profiles(display_name)").eq("guild_id", guildId),
    settingsFor(admin, guildId),
  ]);
  const name = (id: string) =>
    ((profiles ?? []) as unknown as Array<{ critic_id: string; profiles: { display_name: string } | null }>).find((p) => p.critic_id === id)?.profiles
      ?.display_name ?? "Critic";
  const plan = bracketPlan(standings.length, settings.razzie);

  const matchups = await Promise.all(
    ((rows ?? []) as PlayoffMatchupRow[]).map(async (m): Promise<PlayoffMatchupView> => {
      const seats = seatsOf(m);
      const stored = [m.score_a, m.score_b, m.score_c];
      const lines = await roundScores(admin, guildId, season, seats.map((x) => x.id), m.round, settings);
      const size = m.round === "final" ? plan?.finalSize ?? 2 : 2;
      return {
        id: m.id,
        round: m.round,
        is_final: m.is_final,
        winner_id: m.winner_id,
        waiting: Math.max(0, size - seats.length),
        sides: seats.map((x, i) => ({
          critic_id: x.id,
          name: name(x.id),
          seed: x.seed,
          score: stored[i] === null || stored[i] === undefined ? null : Number(stored[i]),
          lines: lines.get(x.id)?.lines ?? [],
        })),
      };
    })
  );
  const order: Record<PlayoffRound, number> = { final: 0, semifinal: 1, razzie: 2 };
  matchups.sort((a, b) => order[a.round] - order[b.round]);
  return {
    matchups,
    dates: awardsDates(season),
    standings: standings.map((s) => ({ ...s, name: name(s.critic_id) })),
    regularSeasonOver: allFinal,
    critics: standings.length,
    razzie: settings.razzie,
  };
}
