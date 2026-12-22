/**
 * Movie Quiz: 10 quick questions a day, the same for everyone (seeded by the date),
 * built from the all-time movie list: guess the year, name the movie from a blurred
 * poster, who directed it, who starred, which made more at the US box office.
 */
import { ALL_TIME_MOVIES, type AllTimeMovie } from "@/content/all-time-movies";
import { seededRandom } from "@/utils/goat";

export type QuizKind = "year" | "poster" | "director" | "star" | "boxoffice";

export interface QuizQuestion {
  kind: QuizKind;
  prompt: string;
  /** Poster to show (blurred for "poster" questions). */
  image: string | null;
  blur: boolean;
  options: string[];
  answer: string;
  /** One line shown after answering. */
  fact: string;
}

export const QUIZ_LENGTH = 10;
export const QUIZ_SECONDS = 15;

const KIND_LABEL: Record<QuizKind, string> = {
  year: "Guess the year",
  poster: "Name that movie",
  director: "Who directed it?",
  star: "Who starred?",
  boxoffice: "Box office showdown",
};
export const quizKindLabel = (k: QuizKind) => KIND_LABEL[k];

function shuffle<T>(xs: T[], rand: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pickDistinct<T>(pool: T[], n: number, rand: () => number, not: (x: T) => boolean = () => false): T[] {
  return shuffle(pool.filter((x) => !not(x)), rand).slice(0, n);
}

const money = (m: number) => (m >= 1000 ? `$${(m / 1000).toFixed(1)}B` : `$${Math.round(m)}M`);

/** The day's quiz. `posters` maps movie id → poster URL (poster questions need one). */
export function buildQuiz(seed: string, posters: Record<string, string>): QuizQuestion[] {
  const rand = seededRandom(`flickspicks-quiz-${seed}`);
  const movies = shuffle(ALL_TIME_MOVIES, rand);
  const withPoster = movies.filter((m) => posters[m.id]);
  const kinds: QuizKind[] = shuffle(["year", "year", "poster", "poster", "director", "director", "star", "star", "boxoffice", "boxoffice"], rand);
  const used = new Set<string>();
  const next = (list: AllTimeMovie[]) => {
    const m = list.find((x) => !used.has(x.id)) ?? list[0];
    used.add(m.id);
    return m;
  };
  const out: QuizQuestion[] = [];
  for (const kind of kinds) {
    if (kind === "year") {
      const m = next(withPoster.length ? withPoster : movies);
      const offsets = shuffle([-12, -7, -4, -2, 3, 5, 9, 14], rand).slice(0, 3);
      const options = shuffle([m.year, ...offsets.map((o) => m.year + o).filter((y) => y <= 2026)].slice(0, 4), rand).map(String);
      out.push({ kind, prompt: `What year did ${m.title} come out?`, image: posters[m.id] ?? null, blur: false, options, answer: String(m.year), fact: `${m.title}, directed by ${m.director}.` });
    } else if (kind === "poster") {
      const m = next(withPoster.length ? withPoster : movies);
      const wrong = pickDistinct(movies, 3, rand, (x) => x.id === m.id || x.title === m.title).map((x) => x.title);
      out.push({ kind, prompt: "Which movie is this poster from?", image: posters[m.id] ?? null, blur: true, options: shuffle([m.title, ...wrong], rand), answer: m.title, fact: `${m.title} (${m.year}), starring ${m.lead}.` });
    } else if (kind === "director") {
      const m = next(movies);
      const wrong = [...new Set(pickDistinct(movies, 12, rand, (x) => x.director === m.director).map((x) => x.director))].slice(0, 3);
      out.push({ kind, prompt: `Who directed ${m.title} (${m.year})?`, image: posters[m.id] ?? null, blur: false, options: shuffle([m.director, ...wrong], rand), answer: m.director, fact: `${m.director} directed ${m.title}.` });
    } else if (kind === "star") {
      const m = next(movies);
      const wrong = [...new Set(pickDistinct(movies, 12, rand, (x) => x.lead === m.lead || x.colead === m.lead).map((x) => x.lead))].slice(0, 3);
      out.push({ kind, prompt: `Who starred in ${m.title} (${m.year})?`, image: posters[m.id] ?? null, blur: false, options: shuffle([m.lead, ...wrong], rand), answer: m.lead, fact: `${m.lead} led ${m.title}.` });
    } else {
      const a = next(movies);
      const b = movies.find((x) => !used.has(x.id) && Math.abs(x.adj - a.adj) > a.adj * 0.15) ?? next(movies);
      used.add(b.id);
      const winner = a.adj >= b.adj ? a : b;
      out.push({
        kind,
        prompt: "Which made more at the US box office (in today's dollars)?",
        image: null,
        blur: false,
        options: shuffle([a.title, b.title], rand),
        answer: winner.title,
        fact: `${a.title}: ${money(a.adj)} · ${b.title}: ${money(b.adj)}.`,
      });
    }
  }
  return out.slice(0, QUIZ_LENGTH);
}
