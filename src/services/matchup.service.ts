import { buildSchedule, orderForSchedule, FIELD, median } from "@/utils/schedule";
import { seasonMonths, isSeasonMonthOver } from "@/utils/season";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Matchup, MatchupWithScores, MatchupScore, SeasonStandings, MonthlyStanding } from "@/types";
import type { MatchupRow, MatchupScoreRow } from "@/types/database";
import { USE_MOCK } from "@/lib/flags";

// Without generated Supabase types, join queries infer as never; use local shapes.
type MatchupWithScoresRaw = MatchupRow & { matchup_scores: MatchupScoreRow[] };

// ── Mock helpers ─────────────────────────────────────────────────────────────

async function getMockMatchups(): Promise<Matchup[]> {
  const data = await import("@/mocks/data/matchups.json");
  return data.default as Matchup[];
}

async function getMockScores(): Promise<MatchupScore[]> {
  const data = await import("@/mocks/data/matchup_scores.json");
  return data.default as MatchupScore[];
}

// ── Public API ────────────────────────────────────────────────────────────────

export async function getMatchupsForGuild(
  guildId: string,
  seasonYear: number
): Promise<Array<Matchup & { matchup_scores?: Array<{ critic_id: string; total_score: number }> | null }>> {
  if (USE_MOCK) {
    const matchups = await getMockMatchups();
    return matchups.filter((m) => m.guild_id === guildId && m.season_year === seasonYear);
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("matchups")
    .select("*, matchup_scores(critic_id, total_score)")
    .eq("guild_id", guildId)
    .eq("season_year", seasonYear)
    .order("month");
  return (data ?? []) as unknown as Array<Matchup & { matchup_scores: Array<{ critic_id: string; total_score: number }> | null }>;
}

export async function getMatchupByMonth(
  guildId: string,
  seasonYear: number,
  month: number
): Promise<MatchupWithScores[]> {
  if (USE_MOCK) {
    const [matchups, scores] = await Promise.all([getMockMatchups(), getMockScores()]);
    const { default: profiles } = await import("@/mocks/data/profiles.json");

    return matchups
      .filter((m) => m.guild_id === guildId && m.season_year === seasonYear && m.month === month)
      .map((m) => ({
        ...m,
        critic_a: profiles.find((p) => p.id === m.critic_a_id)!,
        critic_b: profiles.find((p) => p.id === m.critic_b_id)!,
        score_a: scores.find((s) => s.matchup_id === m.id && s.critic_id === m.critic_a_id) ?? null,
        score_b: scores.find((s) => s.matchup_id === m.id && s.critic_id === m.critic_b_id) ?? null,
      }));
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("matchups")
    .select(`
      *,
      critic_a:profiles!matchups_critic_a_id_fkey(id, display_name, avatar_url),
      critic_b:profiles!matchups_critic_b_id_fkey(id, display_name, avatar_url),
      matchup_scores(*)
    `)
    .eq("guild_id", guildId)
    .eq("season_year", seasonYear)
    .eq("month", month)
    .order("is_bye");

  type Raw = MatchupRow & {
    critic_a: MatchupWithScores["critic_a"];
    critic_b: MatchupWithScores["critic_b"];
    matchup_scores: MatchupScoreRow[] | null;
  };
  const { data: teams } = await supabase.from("guild_critics").select("critic_id, team_name").eq("guild_id", guildId);
  const team = (id: string) => teams?.find((t) => t.critic_id === id)?.team_name ?? null;
  return ((data ?? []) as unknown as Raw[]).map(({ matchup_scores, ...m }) => ({
    ...m,
    critic_a: { ...m.critic_a, team_name: team(m.critic_a_id) },
    critic_b: { ...m.critic_b, team_name: team(m.critic_b_id) },
    score_a: matchup_scores?.find((sc) => sc.critic_id === m.critic_a_id) ?? null,
    score_b: m.is_bye ? null : matchup_scores?.find((sc) => sc.critic_id === m.critic_b_id) ?? null,
  }));
}

export async function getSeasonStandings(
  guildId: string,
  seasonYear: number
): Promise<SeasonStandings> {
  if (USE_MOCK) {
    const [matchups, scores] = await Promise.all([getMockMatchups(), getMockScores()]);
    const { default: profiles } = await import("@/mocks/data/profiles.json");

    const guildMatchups = matchups.filter(
      (m) => m.guild_id === guildId && m.season_year === seasonYear
    );

    const criticIds = [
      ...new Set(guildMatchups.flatMap((m) => [m.critic_a_id, m.critic_b_id])),
    ];

    const standings: MonthlyStanding[] = criticIds.map((id) => {
      const profile = profiles.find((p) => p.id === id);
      const completedMatchups = guildMatchups.filter(
        (m) => m.winner_id !== null && (m.critic_a_id === id || m.critic_b_id === id)
      );
      const wins = completedMatchups.filter((m) => m.winner_id === id).length;
      const losses = completedMatchups.length - wins;
      const pointsFor = scores
        .filter((s) => s.critic_id === id)
        .reduce((sum, s) => sum + s.total_score, 0);
      const pointsAgainst = scores
        .filter((s) => {
          const m = guildMatchups.find((m) => m.id === s.matchup_id);
          return m && (m.critic_a_id === id || m.critic_b_id === id) && s.critic_id !== id;
        })
        .reduce((sum, s) => sum + s.total_score, 0);

      return {
        critic_id: id,
        display_name: profile?.display_name ?? "Unknown",
        avatar_url: profile?.avatar_url ?? null,
        wins,
        losses,
        points_for: Math.round(pointsFor * 100) / 100,
        points_against: Math.round(pointsAgainst * 100) / 100,
      };
    });

    standings.sort((a, b) => b.wins - a.wins || b.points_for - a.points_for);

    return {
      season_year: seasonYear,
      guild_id: guildId,
      standings,
      last_updated: new Date().toISOString(),
    };
  }

  const supabase = await createClient();
  const [{ data: rawMatchups }, { data: members }] = await Promise.all([
    supabase
      .from("matchups")
      .select("*, matchup_scores(*)")
      .eq("guild_id", guildId)
      .eq("season_year", seasonYear),
    supabase
      .from("guild_critics")
      .select("critic_id, team_name, profiles(id, display_name, avatar_url)")
      .eq("guild_id", guildId),
  ]);
  const matchups = (rawMatchups ?? []) as unknown as MatchupWithScoresRaw[];
  type MemberRow = { critic_id: string; team_name: string | null; profiles: { display_name: string; avatar_url: string | null } | null };

  // Every guild member appears in the table, even before any matchup is scored
  const criticMap = new Map<string, MonthlyStanding>();
  for (const m of (members ?? []) as unknown as MemberRow[]) {
    criticMap.set(m.critic_id, {
      critic_id: m.critic_id,
      display_name: m.profiles?.display_name ?? "Critic",
      team_name: m.team_name,
      avatar_url: m.profiles?.avatar_url ?? null,
      wins: 0,
      losses: 0,
      ties: 0,
      points_for: 0,
      points_against: 0,
    });
  }

  // The Field each month: the median of every head-to-head score that month.
  const fieldByMonth = new Map<number, number>();
  for (const month of new Set(matchups.map((x) => x.month))) {
    const totals = matchups
      .filter((x) => x.month === month && !x.is_bye)
      .flatMap((x) => (x.matchup_scores ?? []).map((sc) => Number(sc.total_score)));
    if (totals.length) fieldByMonth.set(month, median(totals));
  }

  for (const matchup of matchups) {
    if (matchup.is_bye) {
      // Playing the Field: their score against the guild median that month.
      const standing = criticMap.get(matchup.critic_a_id);
      const mine = matchup.matchup_scores?.find((sc) => sc.critic_id === matchup.critic_a_id);
      const field = fieldByMonth.get(matchup.month);
      if (!standing || !mine || field === undefined) continue;
      standing.points_for += Number(mine.total_score);
      standing.points_against += field;
      if (matchup.is_final) {
        const my = Number(mine.total_score);
        if (Math.abs(my - field) < 0.005) standing.ties = (standing.ties ?? 0) + 1;
        else if (my > field) standing.wins++;
        else standing.losses++;
      }
      continue;
    }
    const pair = [matchup.critic_a_id, matchup.critic_b_id];
    for (const criticId of pair) {
      const standing = criticMap.get(criticId);
      if (!standing) continue; // critic has since left the guild
      const opponentId = pair.find((id) => id !== criticId);
      const mine = matchup.matchup_scores?.find((sc) => sc.critic_id === criticId);
      const theirs = matchup.matchup_scores?.find((sc) => sc.critic_id === opponentId);
      if (mine) standing.points_for += Number(mine.total_score);
      if (theirs) standing.points_against += Number(theirs.total_score);
      if (matchup.is_final) {
        if (matchup.winner_id === null) standing.ties = (standing.ties ?? 0) + 1;
        else if (matchup.winner_id === criticId) standing.wins++;
        else standing.losses++;
      }
    }
  }

  return {
    season_year: seasonYear,
    guild_id: guildId,
    standings: [...criticMap.values()].sort(
      (a, b) => b.wins - a.wins || (a.losses - b.losses) || b.points_for - a.points_for
    ),
    last_updated: new Date().toISOString(),
  };
}

type SupabaseClientLike = Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

/**
 * Builds the April→March round-robin schedule for a guild's season.
 * Idempotent: does nothing if the season already has matchups.
 * With an odd number of critics, one critic each month plays the Field (the guild's median score
 * that month), stored as a matchup against themselves with is_bye = true.
 */
export async function generateMatchupSchedule(
  guildId: string,
  criticIds: string[],
  seasonYear: number,
  client?: SupabaseClientLike,
  opts: { months?: number[] } = {}
): Promise<void> {
  if (USE_MOCK) return;
  if (criticIds.length < 2) return;

  const supabase = client ?? (await createClient());

  const { count } = await supabase
    .from("matchups")
    .select("id", { count: "exact", head: true })
    .eq("guild_id", guildId)
    .eq("season_year", seasonYear);
  if ((count ?? 0) > 0) return;

  // Only months that haven't ended yet — a guild that drafts in December
  // plays December → March; earlier months can't be scored fairly.
  // (The admin simulator passes its own months to replay a past season.)
  const months =
    opts.months ??
    seasonMonths()
      .map((m) => m.month)
      .filter((month) => !isSeasonMonthOver(seasonYear, month));
  if (months.length === 0) return;
  // Same order and pairing as the preview people saw before the draft (see utils/schedule).
  const { data: members } = await supabase.from("guild_critics").select("critic_id, joined_at").eq("guild_id", guildId);
  const known = new Map(((members ?? []) as Array<{ critic_id: string; joined_at: string | null }>).map((m) => [m.critic_id, m.joined_at]));
  const ordered = orderForSchedule(criticIds.map((id) => ({ critic_id: id, joined_at: known.get(id) ?? null })));
  const matchups = buildSchedule(ordered, months).map((g) => {
    const field = g.b === FIELD;
    return {
      guild_id: guildId,
      season_year: seasonYear,
      month: g.month,
      critic_a_id: g.a,
      // Playing the Field is stored like the old bye: against themselves, is_bye = true.
      critic_b_id: field ? g.a : g.b,
      winner_id: null,
      is_bye: field,
      is_final: false,
    };
  });

  const { error } = await supabase.from("matchups").insert(matchups);
  if (error) throw new Error(`Failed to create matchup schedule: ${error.message}`);
}
