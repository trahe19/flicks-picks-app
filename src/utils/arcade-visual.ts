/** Shapes for the pictures on Arcade posts in the Lobby (safe to import from client code). */
import type { QuizKind } from "@/utils/quiz";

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

const QUIZ_KIND_SHORT: Record<QuizKind, string> = { year: "Year", poster: "Poster", director: "Director", star: "Star", boxoffice: "Box office" };
export const quizShort = (k: QuizKind) => QUIZ_KIND_SHORT[k];
