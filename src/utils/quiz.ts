/**
 * Movie Quiz: 10 quick questions a day, the same for everyone (seeded by the date),
 * built from the all-time movie list: guess the year, name the movie from a blurred
 * poster, who directed it, who starred, which made more at the US box office.
 */
import { ALL_TIME_MOVIES, type AllTimeMovie } from "@/content/all-time-movies";
import { seededRandom } from "@/utils/goat";

export type QuizKind = "year" | "poster" | "director" | "star" | "boxoffice" | "bestpic" | "studio" | "critics" | "oscars" | "costar" | "filmography" | "starredin" | "oldest";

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
  bestpic: "Best Picture",
  studio: "Which studio?",
  critics: "Critics' pick",
  oscars: "Oscar count",
  costar: "Co-star",
  filmography: "Filmography",
  starredin: "Star power",
  oldest: "Time machine",
};
export const QUIZ_KIND_SHORT: Record<QuizKind, string> = {
  year: "Year",
  poster: "Poster",
  director: "Director",
  star: "Star",
  boxoffice: "Box office",
  bestpic: "Best Pic",
  studio: "Studio",
  critics: "Critics",
  oscars: "Oscars",
  costar: "Co-star",
  filmography: "Director",
  starredin: "Star",
  oldest: "Oldest",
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
/** Movies the daily quiz draws from (the list as of Dec 26, 2026; newer rows are left out so past days never change). */
const DAILY_POOL = 918;

export function buildQuiz(seed: string, posters: Record<string, string>): QuizQuestion[] {
  const rand = seededRandom(`flickspicks-quiz-${seed}`);
  const day = seed.slice(0, 10);
  // From Dec 26, 2026 a daily quiz depends only on its date: the movie pool is frozen (rows added to
  // the list later don't change it) and which posters have loaded doesn't change the picks (that
  // reshuffled a day's questions mid-day and marked people's saved answers wrong).
  const stable = /^\d{4}-\d{2}-\d{2}$/.test(seed) && day >= "2026-12-26";
  const movies = shuffle(stable ? ALL_TIME_MOVIES.slice(0, DAILY_POOL) : ALL_TIME_MOVIES, rand);
  const withPoster = stable ? movies : movies.filter((m) => posters[m.id]);
  // From Dec 24, 2026 each day draws 7 of 13 question types (so no two days feel alike).
  const ALL: QuizKind[] = ["year", "poster", "director", "star", "boxoffice", "bestpic", "studio", "critics", "oscars", "costar", "filmography", "starredin", "oldest"];
  const kinds: QuizKind[] =
    day < "2026-12-24"
      ? shuffle(["year", "year", "poster", "poster", "director", "director", "star", "star", "boxoffice", "boxoffice"], rand)
      : (() => {
          const today = shuffle(ALL, rand).slice(0, 7);
          return shuffle([...today, ...shuffle(today, rand).slice(0, 3)], rand);
        })();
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
      out.push(
        posters[m.id] || !stable
          ? { kind, prompt: "Which movie is this poster from?", image: posters[m.id] ?? null, blur: true, options: shuffle([m.title, ...wrong], rand), answer: m.title, fact: `${m.title} (${m.year}), starring ${m.lead}.` }
          : { kind, prompt: `Which ${m.year} movie starred ${m.lead}?`, image: null, blur: false, options: shuffle([m.title, ...wrong], rand), answer: m.title, fact: `${m.title} (${m.year}), directed by ${m.director}.` },
      );
    } else if (kind === "director") {
      const m = next(movies);
      const wrong = [...new Set(pickDistinct(movies, 12, rand, (x) => x.director === m.director).map((x) => x.director))].slice(0, 3);
      out.push({ kind, prompt: `Who directed ${m.title} (${m.year})?`, image: posters[m.id] ?? null, blur: false, options: shuffle([m.director, ...wrong], rand), answer: m.director, fact: `${m.director} directed ${m.title}.` });
    } else if (kind === "star") {
      const m = next(movies);
      const wrong = [...new Set(pickDistinct(movies, 12, rand, (x) => x.lead === m.lead || x.colead === m.lead).map((x) => x.lead))].slice(0, 3);
      out.push({ kind, prompt: `Who starred in ${m.title} (${m.year})?`, image: posters[m.id] ?? null, blur: false, options: shuffle([m.lead, ...wrong], rand), answer: m.lead, fact: `${m.lead} led ${m.title}.` });
    } else if (kind === "bestpic") {
      const m = next(movies.filter((x) => x.bp));
      const wrong = pickDistinct(movies, 3, rand, (x) => x.bp || x.id === m.id).map((x) => x.title);
      out.push({ kind, prompt: "Which of these won Best Picture?", image: null, blur: false, options: shuffle([m.title, ...wrong], rand), answer: m.title, fact: `${m.title} won Best Picture (${m.year}).` });
    } else if (kind === "studio") {
      const m = next(movies);
      const studios = [...new Set(movies.map((x) => x.studio))].filter((x) => x !== m.studio);
      out.push({ kind, prompt: `Which studio released ${m.title} (${m.year})?`, image: posters[m.id] ?? null, blur: false, options: shuffle([m.studio, ...shuffle(studios, rand).slice(0, 3)], rand), answer: m.studio, fact: `${m.title} came from ${m.studio}.` });
    } else if (kind === "critics") {
      const a = next(movies);
      const b = movies.find((x) => !used.has(x.id) && Math.abs(x.rt - a.rt) >= 8) ?? next(movies);
      used.add(b.id);
      const winner = a.rt >= b.rt ? a : b;
      out.push({ kind, prompt: "Which one did critics like more (Rotten Tomatoes)?", image: null, blur: false, options: shuffle([a.title, b.title], rand), answer: winner.title, fact: `${a.title}: ${a.rt}% · ${b.title}: ${b.rt}%.` });
    } else if (kind === "oscars") {
      const m = next(movies.filter((x) => x.wins >= 1));
      const opts = [...new Set([m.wins, ...shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 11].filter((n) => n !== m.wins), rand)])].slice(0, 4);
      out.push({ kind, prompt: `How many Oscars did ${m.title} win?`, image: posters[m.id] ?? null, blur: false, options: shuffle(opts, rand).map(String), answer: String(m.wins), fact: `${m.title} won ${m.wins} Oscar${m.wins === 1 ? "" : "s"}.` });
    } else if (kind === "costar") {
      const m = next(movies.filter((x) => x.colead));
      const wrong = [...new Set(pickDistinct(movies, 14, rand, (x) => x.lead === m.colead || x.lead === m.lead).map((x) => x.lead))].slice(0, 3);
      out.push({ kind, prompt: `Who starred alongside ${m.lead} in ${m.title}?`, image: posters[m.id] ?? null, blur: false, options: shuffle([m.colead!, ...wrong], rand), answer: m.colead!, fact: `${m.lead} and ${m.colead} shared ${m.title} (${m.year}).` });
    } else if (kind === "filmography") {
      const m = next(movies);
      const wrong = pickDistinct(movies, 3, rand, (x) => x.director === m.director).map((x) => x.title);
      out.push({ kind, prompt: `Which of these did ${m.director} direct?`, image: null, blur: false, options: shuffle([m.title, ...wrong], rand), answer: m.title, fact: `${m.director} directed ${m.title} (${m.year}).` });
    } else if (kind === "starredin") {
      const m = next(movies);
      const wrong = pickDistinct(movies, 3, rand, (x) => x.lead === m.lead || x.colead === m.lead).map((x) => x.title);
      out.push({ kind, prompt: `Which of these starred ${m.lead}?`, image: null, blur: false, options: shuffle([m.title, ...wrong], rand), answer: m.title, fact: `${m.lead} led ${m.title} (${m.year}).` });
    } else if (kind === "oldest") {
      const picks: AllTimeMovie[] = [];
      for (const x of movies) {
        if (used.has(x.id) || picks.some((p) => Math.abs(p.year - x.year) < 3)) continue;
        picks.push(x);
        if (picks.length === 4) break;
      }
      picks.forEach((x) => used.add(x.id));
      const first = [...picks].sort((a, b) => a.year - b.year)[0];
      out.push({ kind, prompt: "Which of these came out first?", image: null, blur: false, options: shuffle(picks.map((x) => x.title), rand), answer: first.title, fact: picks.sort((a, b) => a.year - b.year).map((x) => `${x.title} (${x.year})`).join(" · ") });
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
