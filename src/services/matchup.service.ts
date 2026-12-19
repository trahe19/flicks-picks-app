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

  for (const matchup of matchups) {
    if (matchup.is_bye) continue; // byes don't count toward W/L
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
 * With an odd number of critics, one critic gets a bye each month
 * (stored as a matchup against themselves with is_bye = true).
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
  const BYE = "__bye__";
  const rotation = criticIds.length % 2 === 0 ? [...criticIds] : [...criticIds, BYE];
  const half = rotation.length / 2;

  const matchups = [];
  for (const month of months) {
    for (let i = 0; i < half; i++) {
      const a = rotation[i];
      const b = rotation[rotation.length - 1 - i];
      const isBye = a === BYE || b === BYE;
      const real = a === BYE ? b : a;
      matchups.push({
        guild_id: guildId,
        season_year: seasonYear,
        month,
        critic_a_id: isBye ? real : a,
        critic_b_id: isBye ? real : b,
        winner_id: null,
        is_bye: isBye,
        is_final: false,
      });
    }
    // Circle-method rotation: keep the first slot fixed, rotate the rest
    rotation.splice(1, 0, rotation.pop()!);
  }

  const { error } = await supabase.from("matchups").insert(matchups);
  if (error) throw new Error(`Failed to create matchup schedule: ${error.message}`);
}
