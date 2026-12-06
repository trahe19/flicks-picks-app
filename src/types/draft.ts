import type { DraftRow, DraftPickRow } from "./database";
import type { Movie, MovieWithStats } from "./movie";
import type { Profile } from "./critic";

export type Draft = DraftRow;
export type DraftPick = DraftPickRow;
export type DraftFormat = "snake" | "auction" | "linear" | "custom";
export type DraftStatus = "pending" | "active" | "completed" | "cancelled";

export interface DraftWithPicks extends Draft {
  picks: DraftPickRow[];
}

export interface DraftPickWithMovie extends DraftPickRow {
  movie: Movie;
  critic: Pick<Profile, "id" | "display_name" | "avatar_url">;
}

export interface DraftBoardState {
  draft: Draft;
  picks: DraftPickWithMovie[];
  currentPickIndex: number;
  currentCriticId: string;
  timeRemainingSeconds: number;
  availableMovies: MovieWithStats[];
  isMyTurn: boolean;
  participants: Pick<Profile, "id" | "display_name" | "avatar_url">[];
}

export interface CreateDraftInput {
  guild_id: string;
  season_year: number;
  format: DraftFormat;
  scheduled_at?: string;
  draft_order: string[];   // critic ids in pick order
  rounds: number;
  time_per_pick_seconds: number;
}

/** Strategy interface — snake, auction, linear all implement this. */
export interface DraftStrategy {
  readonly format: DraftFormat;
  /** Returns the critic_id who picks at a given overall pick number (0-indexed). */
  getCriticForPick(pickIndex: number, criticIds: string[], rounds: number): string;
  /** Returns the pick number within the round. */
  getPickInRound(pickIndex: number, criticCount: number): number;
  /** Returns the round number (1-indexed). */
  getRound(pickIndex: number, criticCount: number): number;
}
