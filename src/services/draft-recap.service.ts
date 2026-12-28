/**
 * Draft night recap: your picks and a letter grade (the same grader the mock draft uses, on
 * preseason projections), for the poster-style card people share. SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { preseasonProjections } from "@/services/preseason.service";
import { gradeDraft, type GradedPick } from "@/utils/draft-grades";
import { seasonMonths } from "@/utils/season";
import { releaseMonth } from "@/utils/month-colors";

export interface DraftRecap {
  guildName: string;
  season: number;
  name: string;
  grade: string | null;
  rank: number | null;
  of: number;
  bestValue: string | null;
  picks: Array<{ title: string; poster_url: string | null }>;
}

export async function getDraftRecap(guildId: string, userId: string): Promise<DraftRecap | null> {
  const admin = createAdminClient();
  const [{ data: guild }, { data: drafts }, { data: member }] = await Promise.all([
    admin.from("guilds").select("name, season_year").eq("id", guildId).maybeSingle(),
    admin.from("drafts").select("id, status").eq("guild_id", guildId).order("created_at", { ascending: false }).limit(1),
    admin.from("guild_critics").select("team_name, profiles(display_name)").eq("guild_id", guildId).eq("critic_id", userId).maybeSingle(),
  ]);
  const draft = drafts?.[0];
  if (!guild || !member || draft?.status !== "completed") return null;
  const { data: picks } = await admin.from("draft_picks").select("round, pick_number, critic_id, movie_id").eq("draft_id", draft.id).not("movie_id", "is", null).order("pick_number");
  const ids = [...new Set((picks ?? []).map((p) => p.movie_id!))];
  type Mv = { id: string; title: string; poster_url: string | null; release_date: string | null; genres: string[] | null; movie_stats: { budget_usd: number | null } | Array<{ budget_usd: number | null }> | null };
  const { data: rawMovies } = ids.length ? await admin.from("movies").select("id, title, poster_url, release_date, genres, movie_stats(budget_usd)").in("id", ids) : { data: [] };
  const movies = (rawMovies ?? []) as unknown as Mv[];
  const budgetOf = (m: Mv) => (Array.isArray(m.movie_stats) ? m.movie_stats[0]?.budget_usd : m.movie_stats?.budget_usd) ?? null;
  const byId = new Map(movies.map((m) => [m.id, m]));
  let proj = new Map<string, { proj: number; actual: number | null }>();
  try {
    proj = await preseasonProjections(
      guild.season_year,
      movies.filter((m) => m.release_date).map((m) => ({ id: m.id, title: m.title, release_date: m.release_date!, genres: m.genres ?? [], budget: budgetOf(m) })),
    );
  } catch {
    /* no grade without projections */
  }
  const teams = [...new Set((picks ?? []).map((p) => p.critic_id))].map((critic_id) => ({
    critic_id,
    picks: (picks ?? [])
      .filter((p) => p.critic_id === critic_id)
      .map((p): GradedPick => {
        const m = byId.get(p.movie_id!);
        return { round: p.round, pick: p.pick_number, key: p.movie_id!, title: m?.title ?? "", proj: Number.isFinite(proj.get(p.movie_id!)?.proj) ? proj.get(p.movie_id!)!.proj : 0, month: releaseMonth(m?.release_date) };
      }),
  }));
  const graded = proj.size && [...proj.values()].some((x) => Number.isFinite(x.proj)) ? gradeDraft(teams, seasonMonths().map((m) => m.month)) : [];
  const mine = graded.find((g) => g.critic_id === userId) ?? null;
  const order = [...graded].sort((a, b) => b.total - a.total);
  type M = { team_name: string | null; profiles: { display_name: string } | null };
  const mm = member as unknown as M;
  return {
    guildName: guild.name,
    season: guild.season_year,
    name: mm.team_name?.trim() || mm.profiles?.display_name || "My team",
    grade: mine?.grade ?? null,
    rank: mine ? order.findIndex((g) => g.critic_id === userId) + 1 : null,
    of: teams.length,
    bestValue: mine?.bestValue?.title ?? null,
    picks: (picks ?? []).filter((p) => p.critic_id === userId).map((p) => ({ title: byId.get(p.movie_id!)?.title ?? "", poster_url: byId.get(p.movie_id!)?.poster_url ?? null })),
  };
}
