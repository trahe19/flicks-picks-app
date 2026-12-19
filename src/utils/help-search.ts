import { HELP_ARTICLES, type HelpArticle } from "@/content/help";
import { wordMatches } from "@/utils/fuzzy";

const STOP = new Set(["a", "an", "the", "is", "do", "does", "how", "what", "i", "my", "to", "of", "in", "can", "it", "and", "or", "for", "on", "work", "works"]);

function words(s: string): string[] {
  return s.toLowerCase().replace(/[^a-z0-9$ ]/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w));
}

/**
 * Tiny keyword matcher for the help articles. Runs on server (search API) and
 * client (Help widget) — no network, instant. Prefix matches and typos count, so "draf" and "scorring" still find answers.
 */
export function searchHelp(query: string, limit = 3): HelpArticle[] {
  const q = words(query);
  if (!q.length) return [];
  const scored = HELP_ARTICLES.map((a) => {
    const hay = words(`${a.question} ${a.keywords.join(" ")}`);
    const phrase = a.keywords.some((k) => k.includes(" ") && query.toLowerCase().includes(k)) ? 3 : 0;
    let score = phrase;
    for (const w of q) {
      if (hay.includes(w)) {
        score += 2;
        continue;
      }
      if (w.length < 3) continue;
      let best = 0;
      for (const h of hay) {
        if (h.length < 3) continue;
        if (Math.abs(h.length - w.length) <= 2 && wordMatches(w, h)) best = Math.max(best, 1.5); // typo
        else if (h.startsWith(w) || w.startsWith(h)) best = Math.max(best, 1); // partial word
      }
      score += best;
    }
    return { a, score };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((x, y) => y.score - x.score)
    .slice(0, limit)
    .map((s) => s.a);
}
