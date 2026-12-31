/**
 * Awards Ballot (Arcade): pick a winner in every Oscar category before the show.
 * Points per correct pick: Best Picture 3, other major categories 2, craft 1.
 * Nominees come from award_results (entered by admins). SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { awardsDates } from "@/services/playoff.service";
import { AWARD_CATEGORIES, type AwardTier } from "@/utils/playoffs";

export const BALLOT_POINTS: Record<AwardTier, number> = { picture: 3, major: 2, craft: 1 };

/** Ballots lock at 5 PM Eastern on Oscar day (22:00 UTC). */
export function ballotLock(season: number): Date {
  return new Date(`${awardsDates(season).oscars}T22:00:00Z`);
}

export interface BallotCategory {
  name: string;
  tier: AwardTier;
  nominees: Array<{ id: string; label: string; won: boolean }>;
  myPick: string | null;
  decided: boolean;
}

/**
 * The season whose Oscars are coming up (or happened in the last few days): the 2026 season's
 * Oscars are in March 2027, so from late March 2026 the ballot looks ahead to those.
 */
export function ballotSeason(now = new Date()): number {
  const year = now.getUTCFullYear();
  const lastShow = new Date(`${awardsDates(year - 1).oscars}T00:00:00Z`).getTime() + 7 * 86_400_000;
  return now.getTime() <= lastShow ? year - 1 : year;
}

export async function getBallot(season: number, userId: string | null): Promise<BallotCategory[]> {
  const admin = createAdminClient();
  const [{ data: results }, { data: picks }] = await Promise.all([
    admin.from("award_results").select("id, category, won, movies(title), people(name)").eq("season_year", season).eq("show", "oscars"),
    userId ? admin.from("oscar_ballots").select("category, result_id").eq("season_year", season).eq("user_id", userId) : Promise.resolve({ data: [] as Array<{ category: string; result_id: string }> }),
  ]);
  type R = { id: string; category: string; won: boolean; movies: { title: string } | null; people: { name: string } | null };
  const rows = (results ?? []) as unknown as R[];
  return AWARD_CATEGORIES.filter((c) => c.show === "oscars")
    .map((c) => {
      const nominees = rows
        .filter((r) => r.category === c.name)
        .map((r) => ({ id: r.id, label: r.people?.name ? `${r.people.name}, ${r.movies?.title ?? ""}` : r.movies?.title ?? "Nominee", won: r.won }));
      return { name: c.name, tier: c.tier, nominees, myPick: picks?.find((p) => p.category === c.name)?.result_id ?? null, decided: nominees.some((n) => n.won) };
    })
    .filter((c) => c.nominees.length >= 2);
}

export async function savePick(userId: string, season: number, category: string, resultId: string): Promise<void> {
  if (new Date() >= ballotLock(season)) throw new Error("Ballots are locked. The show has started.");
  const admin = createAdminClient();
  const { data: r } = await admin.from("award_results").select("season_year, show, category").eq("id", resultId).maybeSingle();
  if (!r || r.season_year !== season || r.show !== "oscars" || r.category !== category) throw new Error("That isn't a nominee in this category.");
  const { error } = await admin
    .from("oscar_ballots")
    .upsert({ user_id: userId, season_year: season, category, result_id: resultId, updated_at: new Date().toISOString() }, { onConflict: "user_id,season_year,category" });
  if (error) throw new Error(error.message);
}

export interface BallotLeader {
  user_id: string;
  name: string;
  points: number;
  correct: number;
  rank: number;
  isMe: boolean;
}

export async function ballotLeaderboard(season: number, userId: string | null): Promise<BallotLeader[]> {
  const admin = createAdminClient();
  const [{ data: picks }, { data: results }] = await Promise.all([
    admin.from("oscar_ballots").select("user_id, category, result_id").eq("season_year", season),
    admin.from("award_results").select("id, tier, won").eq("season_year", season).eq("show", "oscars").eq("won", true),
  ]);
  const winners = new Map((results ?? []).map((r) => [r.id, r.tier as AwardTier]));
  const by = new Map<string, { points: number; correct: number }>();
  for (const p of picks ?? []) {
    const s = by.get(p.user_id) ?? { points: 0, correct: 0 };
    const tier = winners.get(p.result_id);
    if (tier) {
      s.points += BALLOT_POINTS[tier];
      s.correct++;
    }
    by.set(p.user_id, s);
  }
  const ids = [...by.keys()];
  const { data: profiles } = ids.length ? await admin.from("profiles").select("id, display_name").in("id", ids) : { data: [] };
  return [...by.entries()]
    .sort((a, b) => b[1].points - a[1].points || b[1].correct - a[1].correct)
    .map(([id, s], i) => ({ user_id: id, name: profiles?.find((p) => p.id === id)?.display_name ?? "Critic", points: s.points, correct: s.correct, rank: i + 1, isMe: id === userId }))
    .slice(0, 50);
}
