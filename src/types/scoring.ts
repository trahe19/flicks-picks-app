import type { ScoringConfig } from "./database";

export type { ScoringConfig };

export interface MovieScoreBreakdown {
  movie_id: string;
  title: string;
  box_office_points: number;
  /** The box office the points were figured from (practice seasons: the estimated first 4 weeks). */
  box_office_usd?: number | null;
  /** Regular season: bonus points (the matchup_scores.awards_score column holds bonuses). */
  awards_points: number;
  ratings_points: number;
  total_points: number;
  bonuses?: string[];
  profit_pending?: boolean;
  /** No US box office reported yet: shown as "box office not reported", total floored at 0. */
  box_office_missing?: boolean;
  /** Talent rows (actor/director slots): movie_id is "<personId>:<movieId>". */
  kind?: "movie" | "talent";
  talent_role?: "actor" | "director";
  share?: number;
  person_name?: string;
  movie_title?: string;
  profile_url?: string | null;
  billing?: number;
}

export interface CriticScoreResult {
  critic_id: string;
  total_score: number;
  box_office_score: number;
  awards_score: number;
  ratings_score: number;
  breakdown: MovieScoreBreakdown[];
}
