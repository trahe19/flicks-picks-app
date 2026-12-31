/**
 * Live Arcade matches for 2 to 8 players (GOAT Draft up to 4): shared types and rules (used by the server and every
 * player's screen). Seat 0 = the host (who sent the invites); other seats in the order people joined.
 */
import { QUIZ_LENGTH, QUIZ_SECONDS } from "@/utils/quiz";
import type { Pool, Roster } from "@/utils/goat";
import type { HiloStep } from "@/utils/daily-games";

export type DuelGame = "quiz" | "goat" | "frames" | "grid" | "hilo";
export type DuelStatus = "pending" | "active" | "done" | "declined" | "cancelled" | "expired";
export const DUEL_GAME_LABEL: Record<DuelGame, string> = {
  quiz: "Quiz Duel",
  goat: "GOAT Draft showdown",
  frames: "Frame by Frame race",
  grid: "Movie Grid race",
  hilo: "Higher or Lower race",
};
/** Where each game lives in the Arcade (its tab, and where "back" goes). */
export const DUEL_GAME_HREF: Record<DuelGame, string> = {
  quiz: "/arcade/quiz",
  goat: "/arcade/goat",
  frames: "/arcade/frames",
  grid: "/arcade/grid",
  hilo: "/arcade/higher-lower",
};
/**
 * Most players in one match. Everyone plays at once in the Quiz and the races, so they take 8;
 * GOAT Draft goes in turns (10 picks each, 25 seconds a pick), so 4 keeps a draft under ~15 minutes.
 */
export const MAX_PLAYERS = 8;
export const maxPlayers = (game: DuelGame) => (game === "goat" ? 4 : MAX_PLAYERS);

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
  ready: boolean[];
  /** Current question (−1 before the start, QUIZ_LENGTH when finished). */
  q: number;
  /** When the current question opens (ms since epoch, server clock). */
  qStart: number;
  /** One list per seat. */
  answers: Array<Array<QuizAnswer | null>>;
}
export interface GoatDuelState {
  kind: "goat";
  ready: boolean[];
  started: boolean;
  rosters: Roster[];
  /** Whose pick it is (a seat). */
  turn: number;
  pool: Pool | null;
  rerolls: number[];
  lastPick: { team: number; id: string } | null;
  usedPools: string[];
  best: number[][];
  /** When the current pick's clock started (server clock). */
  turnAt: number;
}

// ── Frame by Frame race: 3 movies, stills unlock on a shared clock, first right answers score most.
export const FRAMES_DUEL_ROUNDS = 3;
/** A new still every few seconds (6 in all), then a few more seconds to guess. */
export const FRAMES_STILL_MS = 6000;
export const FRAMES_ROUND_MS = FRAMES_STILL_MS * 6 + 6000;
export const FRAMES_DUEL_TRIES = 3;
export interface FramesResult {
  tries: number;
  ok: boolean;
  /** How long after the round opened you got it. */
  ms: number;
}
export interface FramesDuelState {
  kind: "frames";
  ready: boolean[];
  round: number;
  /** When the current round opens (server clock). */
  rStart: number;
  stills: string[][];
  /** results[seat][round] */
  results: Array<Array<FramesResult | null>>;
  /** Each finished round's answer (filled in when the round closes). */
  revealed: Array<{ label: string; poster: string | null } | null>;
}
/** Right answers score 100, plus up to 100 for how early (fewer stills, less time). */
export function framesPoints(x: FramesResult | null | undefined): number {
  if (!x?.ok) return 0;
  return 100 + Math.round(100 * Math.max(0, 1 - x.ms / FRAMES_ROUND_MS));
}
export const framesTotal = (list: Array<FramesResult | null>) => list.reduce((n, x) => n + framesPoints(x), 0);
/** A player is finished with a round once they got it or used every guess. */
export const framesSettled = (x: FramesResult | null | undefined) => !!x && (x.ok || x.tries >= FRAMES_DUEL_TRIES);

// ── Higher or Lower race: everyone plays the same chain at once; one miss and your run is over.
export const HILO_DUEL_MS = 75_000;
export interface HiloDuelMovie { id: string; title: string; year: number; adj: number; rt: number; poster: string | null }
export interface HiloDuelState {
  kind: "hilo";
  ready: boolean[];
  startAt: number;
  endsAt: number;
  steps: HiloStep[];
  movies: Record<string, HiloDuelMovie>;
  streak: number[];
  out: boolean[];
}

// ── Movie Grid race: the same grid on every screen, most squares filled when the clock runs out wins.
export const GRID_DUEL_MS = 180_000;
export const GRID_DUEL_GUESSES = 9;
export interface GridDuelPick { id: string; title: string; poster: string | null }
export interface GridDuelState {
  kind: "grid";
  ready: boolean[];
  startAt: number;
  endsAt: number;
  rows: string[];
  cols: string[];
  picks: Array<Record<string, GridDuelPick>>;
  used: number[];
}
export const gridDuelDone = (s: GridDuelState, seat: number) => s.used[seat] >= GRID_DUEL_GUESSES || Object.keys(s.picks[seat] ?? {}).length === 9;

export type DuelState = QuizDuelState | GoatDuelState | FramesDuelState | HiloDuelState | GridDuelState | Record<string, never>;

export interface DuelPlayer {
  id: string;
  name: string;
  avatar: string | null;
}
/** Someone in the challenge picker: everyone you follow, recent opponents first. */
export interface ChallengePerson extends DuelPlayer {
  username: string | null;
  /** Only Premium players can be invited to live challenges. */
  premium: boolean;
  /** Played a live match with you lately. */
  recent: boolean;
}
export interface DuelMatch {
  id: string;
  game: DuelGame;
  status: DuelStatus;
  seed: string;
  state: DuelState;
  version: number;
  /** Everyone in the match, by seat (host first). */
  players: DuelPlayer[];
  /** Invited but haven't answered yet (before the start). */
  invited: DuelPlayer[];
  /** Said no. */
  declined: DuelPlayer[];
  /** Invitees who've already been nudged (one nudge each). */
  nudged: string[];
  hostId: string;
  /** Final scores by seat (null until the end). */
  scores: Array<number | null>;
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

export const emptyQuizState = (n = 2): QuizDuelState => ({
  kind: "quiz",
  ready: Array(n).fill(false),
  q: -1,
  qStart: 0,
  answers: Array.from({ length: n }, () => Array(QUIZ_LENGTH).fill(null)),
});

/** Winners by seat: the highest score (everyone tied for it). */
export function winnersOf(scores: Array<number | null>): number[] {
  const nums = scores.map((x) => x ?? -Infinity);
  const top = Math.max(...nums);
  return nums.map((x, i) => (x === top ? i : -1)).filter((i) => i >= 0);
}
