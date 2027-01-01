/**
 * Any critic's team at a glance, for the pop-up from the standings: each month's starters with what
 * they scored (movies that have opened) or what they're projected to score (not yet). SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { guildNow } from "@/services/clock.service";
import { getLineup } from "@/services/lineup.service";
import { getTalentLineup } from "@/services/talent.service";
import { projectMovies } from "@/services/projections.service";
import { talentShare, roleLabel } from "@/utils/talent";
import { seasonMonths } from "@/utils/season";
import type { MovieScoreBreakdown } from "@/types";

export interface TeamViewRow {
  key: string;
  kind: "movie" | "actor" | "director";
  title: string;
  sub: string;
  image: string | null;
  href: string | null;
  /** "scored": points from the matchup; "projected": not out yet; "pending": out, not scored yet. */
  status: "scored" | "projected" | "pending";
  points: number;
}

export interface TeamViewMonth {
  month: number;
  label: string;
  rows: TeamViewRow[];
  open: number;
  total: number;
}

export interface TeamView {
  criticId: string;
  name: string;
  teamName: string | null;
  months: TeamViewMonth[];
  reserves: Array<{ key: string; title: string; image: string | null; month: number | null }>;
  scored: number;
  projected: number;
}

export async function getTeamView(guildId: string, criticId: string): Promise<TeamView> {
  const admin = createAdminClient();
  const [{ data: member }, { data: guild }, now] = await Promise.all([
    admin.from("guild_critics").select("team_name, profiles(display_name)").eq("guild_id", guildId).eq("critic_id", criticId).maybeSingle(),
    admin.from("guilds").select("season_year, is_simulation").eq("id", guildId).single(),
    guildNow(guildId, admin),
  ]);
  if (!member || !guild) throw new Error("That critic isn't in this guild.");
  const today = now.toISOString().slice(0, 10);
  const asAnticipated = guild.is_simulation === true || today < new Date().toISOString().slice(0, 10);
  const asOf = today < new Date().toISOString().slice(0, 10) ? `?asOf=${today}` : "";

  const [lineup, talent, { data: matchups }] = await Promise.all([
    getLineup(guildId, criticId),
    getTalentLineup(guildId, criticId).catch(() => null),
    admin
      .from("matchups")
      .select("month, matchup_scores(critic_id, breakdown)")
      .eq("guild_id", guildId)
      .eq("season_year", guild.season_year)
      .or(`critic_a_id.eq.${criticId},critic_b_id.eq.${criticId}`),
  ]);
  // What each starter actually scored, from that month's matchup.
  const scoredBy = new Map<string, number>();
  for (const m of (matchups ?? []) as unknown as Array<{ month: number; matchup_scores: Array<{ critic_id: string; breakdown: unknown }> | null }>) {
    const mine = m.matchup_scores?.find((s) => s.critic_id === criticId);
    for (const r of (Array.isArray(mine?.breakdown) ? mine!.breakdown : []) as MovieScoreBreakdown[]) scoredBy.set(`${m.month}:${r.movie_id}`, Number(r.total_points ?? 0));
  }

  const ids = new Set<string>();
  for (const m of lineup.months) for (const e of m.entries) ids.add(e.movie.id);
  for (const t of talent?.months ?? []) for (const s of t.starters) for (const c of s.movies) ids.add(c.movie_id);
  const proj = await projectMovies([...ids], { asAnticipated }).catch(() => new Map<string, number>());

  const months: TeamViewMonth[] = seasonMonths().map(({ month, label }) => {
    const lm = lineup.months.find((x) => x.month === month);
    const rows: TeamViewRow[] = [];
    for (const e of lm?.entries.filter((x) => x.starting) ?? []) {
      const out = !!e.movie.release_date && e.movie.release_date <= today;
      const got = scoredBy.get(`${month}:${e.movie.id}`);
      rows.push({
        key: e.movie.id,
        kind: "movie",
        title: e.movie.title,
        sub: e.movie.release_date ?? "",
        image: e.movie.poster_url,
        href: `/movies/${e.movie.id}${asOf}`,
        status: got !== undefined && out ? "scored" : out ? "pending" : "projected",
        points: got !== undefined && out ? got : proj.get(e.movie.id) ?? 0,
      });
    }
    let open = Math.max(0, lineup.maxStarters - rows.length);
    for (const t of talent?.months.filter((x) => x.month === month) ?? []) {
      open += Math.max(0, t.slots - t.starters.length);
      for (const s of t.starters) {
        const out = s.movies.some((c) => !!c.release_date && c.release_date <= today);
        const got = s.movies.reduce((n, c) => n + (scoredBy.get(`${month}:${s.person_id}:${c.movie_id}`) ?? 0), 0);
        const has = s.movies.some((c) => scoredBy.has(`${month}:${s.person_id}:${c.movie_id}`));
        rows.push({
          key: `${t.role}:${s.person_id}`,
          kind: t.role,
          title: s.name,
          sub: s.movies.map((c) => `${c.title} · ${roleLabel(t.role, c.billing)}`).join(" / "),
          image: s.profile_url,
          href: `/talent/${s.person_id}`,
          status: has && out ? "scored" : out ? "pending" : "projected",
          points: has && out ? got : s.movies.reduce((n, c) => n + (proj.get(c.movie_id) ?? 0) * talentShare(t.role, c.billing), 0),
        });
      }
    }
    return { month, label, rows, open, total: rows.reduce((n, r) => n + r.points, 0) };
  });

  const reserves = lineup.months.flatMap((m) =>
    m.entries.filter((e) => !e.starting).map((e) => ({ key: e.movie.id, title: e.movie.title, image: e.movie.poster_url, month: m.month })),
  );
  const all = months.flatMap((m) => m.rows);
  const p = member.profiles as unknown as { display_name: string } | null;
  return {
    criticId,
    name: p?.display_name ?? "Critic",
    teamName: (member as { team_name?: string | null }).team_name ?? null,
    months: months.filter((m) => m.rows.length || m.open),
    reserves,
    scored: all.filter((r) => r.status === "scored").reduce((n, r) => n + r.points, 0),
    projected: all.filter((r) => r.status !== "scored").reduce((n, r) => n + r.points, 0),
  };
}
