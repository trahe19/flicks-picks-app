import type { MatchupRow, MatchupScoreRow } from "./database";
import type { Profile } from "./critic";

export type Matchup = MatchupRow;
export type MatchupScore = MatchupScoreRow;

export interface MatchupWithScores extends Matchup {
  critic_a: Pick<Profile, "id" | "display_name" | "avatar_url"> & { team_name?: string | null };
  critic_b: Pick<Profile, "id" | "display_name" | "avatar_url"> & { team_name?: string | null };
  score_a: MatchupScore | null;
  score_b: MatchupScore | null;
}

export interface MonthlyStanding {
  critic_id: string;
  display_name: string;
  team_name?: string | null;
  avatar_url: string | null;
  wins: number;
  losses: number;
  ties?: number;
  points_for: number;
  points_against: number;
}

export interface SeasonStandings {
  season_year: number;
  guild_id: string;
  standings: MonthlyStanding[];
  last_updated: string;
}
