/**
 * Live 1v1 Arcade matches: shared types and rules (used by the server and both players' screens).
 * Seat 0 = the player who sent the challenge, seat 1 = the player who accepted.
 */
import { QUIZ_LENGTH, QUIZ_SECONDS } from "@/utils/quiz";
import type { Pool, Roster } from "@/utils/goat";

export type DuelGame = "quiz" | "goat";
export type DuelStatus = "pending" | "active" | "done" | "declined" | "cancelled" | "expired";
export const DUEL_GAME_LABEL: Record<DuelGame, string> = { quiz: "Quiz Duel", goat: "GOAT Draft head-to-head" };

/** Seconds between a reveal and the next question. */
export const QUIZ_GAP_MS = 3000;
/** Head start before the first question / first pick. */
export const START_DELAY_MS = 3500;
/** GOAT pick clock, and how long past it the other player may auto-pick for an absent one. */
export const DUEL_PICK_SECONDS = 25;
export const DUEL_PICK_GRACE_MS = 8000;
/** A challenge nobody answers within this long expires. */
export const INVITE_TTL_MS = 60 * 60 * 1000;

export interface QuizAnswer {
  a: string | null;
  ok: boolean;
  ms: number;
}
export interface QuizDuelState {
  kind: "quiz";
  ready: [boolean, boolean];
  /** Current question (−1 before the start, QUIZ_LENGTH when finished). */
  q: number;
  /** When the current question opens (ms since epoch, server clock). */
  qStart: number;
  answers: [Array<QuizAnswer | null>, Array<QuizAnswer | null>];
}
export interface GoatDuelState {
  kind: "goat";
  ready: [boolean, boolean];
  started: boolean;
  rosters: Roster[];
  turn: 0 | 1;
  pool: Pool | null;
  rerolls: number[];
  lastPick: { team: number; id: string } | null;
  usedPools: string[];
  best: number[][];
  /** When the current pick's clock started (server clock). */
  turnAt: number;
}
export type DuelState = QuizDuelState | GoatDuelState | Record<string, never>;

export interface DuelPlayer {
  id: string;
  name: string;
  avatar: string | null;
}
export interface DuelMatch {
  id: string;
  game: DuelGame;
  status: DuelStatus;
  seed: string;
  state: DuelState;
  version: number;
  players: [DuelPlayer, DuelPlayer];
  scores: [number | null, number | null];
  winnerId: string | null;
  createdAt: string;
  /** Server clock when this was read (for syncing timers). */
  serverNow: number;
}

/** Points for one quiz answer: 100 for right, plus up to 50 for speed. */
export function quizPoints(x: QuizAnswer | null | undefined): number {
  if (!x?.ok) return 0;
  const ms = Math.min(Math.max(x.ms, 0), QUIZ_SECONDS * 1000);
  return 100 + Math.round(50 * (1 - ms / (QUIZ_SECONDS * 1000)));
}
export const quizTotal = (list: Array<QuizAnswer | null>) => list.reduce((n, x) => n + quizPoints(x), 0);
export const quizCorrect = (list: Array<QuizAnswer | null>) => list.filter((x) => x?.ok).length;

export const emptyQuizState = (): QuizDuelState => ({
  kind: "quiz",
  ready: [false, false],
  q: -1,
  qStart: 0,
  answers: [Array(QUIZ_LENGTH).fill(null), Array(QUIZ_LENGTH).fill(null)],
});
