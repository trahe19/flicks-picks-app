/** Shapes for the pictures on Arcade posts in the Lobby (safe to import from client code). */
import { QUIZ_KIND_SHORT, type QuizKind } from "@/utils/quiz";

export interface CardTile {
  label: string;
  title: string;
  image: string | null;
  /** Round photo (a person) instead of a poster. */
  person?: boolean;
}

export interface QuizStrip {
  tiles: Array<{ kind: QuizKind; image: string | null; correct: boolean }>;
  score: number;
  /** Share of that day's players this score beat or tied, 0–100 (null when they were the only one). */
  percentile: number | null;
}

export type ArcadeVisual = { goat?: CardTile[]; quiz?: QuizStrip; lineup?: CardTile[]; score?: number | null };

export const quizShort = (k: QuizKind) => QUIZ_KIND_SHORT[k] ?? k;
