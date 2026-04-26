import { createClient } from "@/lib/supabase/server";
import type { Matchup, MatchupWithScores, MatchupScore, SeasonStandings, MonthlyStanding } from "@/types";

const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK_DATA === "true";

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
): Promise<Matchup[]> {
  if (USE_MOCK) {
    const matchups = await getMockMatchups();
    return matchups.filter((m) => m.guild_id === guildId && m.season_year === seasonYear);
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("matchups")
    .select("*")
    .eq("guild_id", guildId)
    .eq("season_year", seasonYear)
    .order("month");
  return data ?? [];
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
      score_a:matchup_scores!inner(*)
    `)
    .eq("guild_id", guildId)
    .eq("season_year", seasonYear)
    .eq("month", month);

  return (data ?? []) as unknown as MatchupWithScores[];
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
  const { data: matchups } = await supabase
    .from("matchups")
    .select("*, matchup_scores(*)")
    .eq("guild_id", guildId)
    .eq("season_year", seasonYear);

  // Compute standings from raw data
  const criticMap = new Map<string, MonthlyStanding>();
  for (const matchup of matchups ?? []) {
    for (const criticId of [matchup.critic_a_id, matchup.critic_b_id]) {
      if (!criticMap.has(criticId)) {
        criticMap.set(criticId, {
          critic_id: criticId,
          display_name: "",
          avatar_url: null,
          wins: 0,
          losses: 0,
          points_for: 0,
          points_against: 0,
        });
      }
      const standing = criticMap.get(criticId)!;
      const myScore = matchup.matchup_scores?.find(
        (s: MatchupScore) => s.critic_id === criticId
      );
      if (myScore) standing.points_for += myScore.total_score;
      if (matchup.winner_id !== null) {
        matchup.winner_id === criticId ? standing.wins++ : standing.losses++;
      }
    }
  }

  return {
    season_year: seasonYear,
    guild_id: guildId,
    standings: [...criticMap.values()].sort((a, b) => b.wins - a.wins),
    last_updated: new Date().toISOString(),
  };
}

export async function generateMatchupSchedule(
  guildId: string,
  criticIds: string[],
  seasonYear: number
): Promise<void> {
  if (USE_MOCK) return;
  if (criticIds.length < 2) return;

  const supabase = await createClient();
  const months = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3]; // April → March

  const matchups = [];
  for (const month of months) {
    // Simple round-robin rotation
    for (let i = 0; i < Math.floor(criticIds.length / 2); i++) {
      matchups.push({
        guild_id: guildId,
        season_year: seasonYear,
        month,
        critic_a_id: criticIds[i],
        critic_b_id: criticIds[criticIds.length - 1 - i],
        winner_id: null,
        is_bye: false,
      });
    }
    // Rotate array (keep first fixed)
    criticIds.splice(1, 0, criticIds.pop()!);
  }

  await supabase.from("matchups").insert(matchups);
}
