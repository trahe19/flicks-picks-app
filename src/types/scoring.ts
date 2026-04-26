import type { ScoringConfig } from "./database";

export type { ScoringConfig };

export interface MovieScoreBreakdown {
  movie_id: string;
  title: string;
  box_office_points: number;
  awards_points: number;
  ratings_points: number;
  total_points: number;
}

export interface CriticScoreResult {
  critic_id: string;
  total_score: number;
  box_office_score: number;
  awards_score: number;
  ratings_score: number;
  breakdown: MovieScoreBreakdown[];
}
