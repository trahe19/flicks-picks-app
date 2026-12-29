import { HELP_ARTICLES, type HelpArticle } from "@/content/help";
import { wordMatches } from "@/utils/fuzzy";

// Words that say nothing about *which* question it is ("how do I … a movie?").
const STOP = new Set([
  "a", "an", "the", "is", "are", "do", "does", "did", "how", "what", "whats", "when", "why", "where", "who", "which",
  "i", "im", "me", "my", "we", "you", "your", "to", "of", "in", "on", "at", "for", "with", "and", "or", "it", "its",
  "can", "could", "should", "would", "will", "get", "got", "use", "work", "works", "be", "if", "there", "this", "that",
  "go", "goes", "going", "please", "help", "need", "want", "know", "tell", "about", "any", "some", "so", "just", "really",
  "movie", "movies", "film", "films", "flickspicks", "app", "site", "website", "game",
]);

function words(s: string): string[] {
  return s.toLowerCase().replace(/[^a-z0-9$ ]/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w));
}

const DOCS = HELP_ARTICLES.map((a) => ({ a, hay: [...new Set(words(`${a.question} ${a.keywords.join(" ")}`))] }));

/** How well one query word matches an article: exact 1, typo 0.8, partial 0.6. */
function matchWord(w: string, hay: string[]): number {
  if (hay.includes(w)) return 1;
  if (w.length < 3) return 0;
  let best = 0;
  for (const h of hay) {
    if (h.length < 3) continue;
    if (Math.abs(h.length - w.length) <= 2 && wordMatches(w, h)) best = Math.max(best, 0.8);
    else if (h.length >= 4 && w.length >= 4 && (h.startsWith(w) || w.startsWith(h))) best = Math.max(best, 0.6);
  }
  return best;
}

/** Rarer words decide the answer: "trade" matters more than "points", which half the articles mention. */
function weight(w: string): number {
  const df = DOCS.filter((d) => matchWord(w, d.hay) > 0).length;
  return Math.log(1 + DOCS.length / (1 + df));
}

/**
 * Keyword matcher for the help articles, with confidence. Runs on server (search API)
 * and client (Help widget): no network, instant. Typos and partial words count.
 * Returns only answers that cover most of what was asked, so an unknown question
 * gets "I don't know, sending it to the team" instead of a confident wrong answer.
 */
export function searchHelp(query: string, limit = 3, minConfidence = 0.5): HelpArticle[] {
  const q = [...new Set(words(query))];
  if (!q.length) return [];
  const weights = q.map(weight);
  const total = weights.reduce((n, x) => n + x, 0) || 1;
  const lower = query.toLowerCase();

  return DOCS.map(({ a, hay }) => {
    const phrase = a.keywords.some((k) => k.includes(" ") && lower.includes(k)) ? 0.35 : 0;
    const covered = q.reduce((n, w, i) => n + matchWord(w, hay) * weights[i], 0) / total;
    return { a, score: Math.min(1, covered + phrase) };
  })
    .filter((s) => s.score >= minConfidence)
    .sort((x, y) => y.score - x.score)
    .slice(0, limit)
    .map((s) => s.a);
}
