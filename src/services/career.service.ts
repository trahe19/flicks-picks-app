/**
 * A player's fantasy career for their profile: Flicks Cups, Razzies, all-time record,
 * best month, best pick ever, best draft steal, and Monthly Challenge finishes.
 * Real guilds only (practice simulations don't count). SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import type { MovieScoreBreakdown } from "@/types";

export interface Career {
  guilds: number;
  seasons: number;
  wins: number;
  losses: number;
  ties: number;
  cups: Array<{ guild: string; season: number }>;
  razzies: Array<{ guild: string; season: number }>;
  bestMonth: { points: number; guild: string; month: number; season: number } | null;
  bestPick: { title: string; points: number; movieId: string | null } | null;
  bestSteal: { title: string; points: number; round: number; movieId: string } | null;
  challenge: { best: number | null; entries: number };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const monthShort = (m: number) => MONTHS[m - 1] ?? "";

export async function getCareer(userId: string): Promise<Career> {
  const admin = createAdminClient();
  const { data: memberships } = await admin
    .from("guild_critics")
    .select("guild_id, guilds!inner(id, name, season_year, is_simulation)")
    .eq("critic_id", userId)
    .eq("guilds.is_simulation", false);
  type M = { guild_id: string; guilds: { id: string; name: string; season_year: number } };
  const gs = ((memberships ?? []) as unknown as M[]).map((m) => m.guilds);
  const guildIds = gs.map((g) => g.id);
  const nameOf = new Map(gs.map((g) => [g.id, g.name]));

  const empty: Career = {
    guilds: gs.length, seasons: new Set(gs.map((g) => `${g.id}:${g.season_year}`)).size, wins: 0, losses: 0, ties: 0,
    cups: [], razzies: [], bestMonth: null, bestPick: null, bestSteal: null, challenge: { best: null, entries: 0 },
  };
  const { data: ch } = await admin.from("challenge_entries").select("rank").eq("user_id", userId);
  empty.challenge = { entries: ch?.length ?? 0, best: (ch ?? []).reduce<number | null>((b, e) => (e.rank && (b === null || e.rank < b) ? e.rank : b), null) };
  if (!guildIds.length) return empty;

  const [{ data: matchups }, { data: finals }, { data: razzies }] = await Promise.all([
    admin
      .from("matchups")
      .select("id, guild_id, season_year, month, is_final, is_bye, winner_id, critic_a_id, critic_b_id, matchup_scores(critic_id, total_score, breakdown)")
      .in("guild_id", guildIds)
      .or(`critic_a_id.eq.${userId},critic_b_id.eq.${userId}`),
    admin.from("playoff_matchups").select("guild_id, season_year, winner_id").in("guild_id", guildIds).eq("round", "final").eq("is_final", true),
    admin.from("playoff_matchups").select("guild_id, season_year, winner_id, critic_a_id, critic_b_id").in("guild_id", guildIds).eq("round", "razzie" as "final").eq("is_final", true), // consolation final (added with the new playoff format)
  ]);
  type MS = { critic_id: string; total_score: number; breakdown: unknown };
  type MU = { id: string; guild_id: string; season_year: number; month: number; is_final: boolean; is_bye: boolean; winner_id: string | null; matchup_scores: MS[] };
  const pickPoints = new Map<string, { title: string; points: number }>();
  for (const m of (matchups ?? []) as unknown as MU[]) {
    if (m.is_final && !m.is_bye) {
      if (m.winner_id === userId) empty.wins++;
      else if (m.winner_id) empty.losses++;
      else empty.ties++;
    }
    const mine = m.matchup_scores.find((s) => s.critic_id === userId);
    if (!mine) continue;
    const pts = Number(mine.total_score);
    if (!empty.bestMonth || pts > empty.bestMonth.points) {
      empty.bestMonth = { points: pts, guild: nameOf.get(m.guild_id) ?? "", month: m.month, season: m.season_year };
    }
    for (const b of (Array.isArray(mine.breakdown) ? mine.breakdown : []) as MovieScoreBreakdown[]) {
      const key = b.kind === "talent" ? b.movie_id : b.movie_id;
      const prev = pickPoints.get(key);
      pickPoints.set(key, { title: b.title, points: (prev?.points ?? 0) + Number(b.total_points ?? 0) });
    }
  }
  for (const [id, p] of pickPoints) {
    if (!empty.bestPick || p.points > empty.bestPick.points) empty.bestPick = { title: p.title, points: Math.round(p.points * 10) / 10, movieId: id.includes(":") ? null : id };
  }
  empty.cups = (finals ?? []).filter((f) => f.winner_id === userId).map((f) => ({ guild: nameOf.get(f.guild_id) ?? "", season: f.season_year }));
  // The Razzie "winner" is the loser of the consolation final.
  empty.razzies = (razzies ?? [])
    .filter((r) => (r.critic_a_id === userId || r.critic_b_id === userId) && r.winner_id && r.winner_id !== userId)
    .map((r) => ({ guild: nameOf.get(r.guild_id) ?? "", season: r.season_year }));

  // Best draft steal: the late-round movie pick that scored the most.
  const { data: drafts } = await admin.from("drafts").select("id, rounds").in("guild_id", guildIds).eq("status", "completed");
  if (drafts?.length) {
    const { data: picks } = await admin
      .from("draft_picks")
      .select("draft_id, round, movie_id")
      .in("draft_id", drafts.map((d) => d.id))
      .eq("critic_id", userId)
      .not("movie_id", "is", null);
    const roundsOf = new Map(drafts.map((d) => [d.id, d.rounds]));
    for (const p of picks ?? []) {
      const rounds = roundsOf.get(p.draft_id) ?? 1;
      if (p.round <= rounds / 2) continue;
      const pts = pickPoints.get(p.movie_id!);
      if (pts && pts.points > 0 && (!empty.bestSteal || pts.points > empty.bestSteal.points)) {
        empty.bestSteal = { title: pts.title, points: Math.round(pts.points * 10) / 10, round: p.round, movieId: p.movie_id! };
      }
    }
  }
  return empty;
}
