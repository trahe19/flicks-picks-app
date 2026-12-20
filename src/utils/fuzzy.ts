/**
 * Forgiving text matching for search: ignores case, accents and punctuation,
 * and tolerates typos ("opeheimer" → "Oppenheimer", "cristopher nolan" → "Christopher Nolan").
 * Pure functions, safe on server and client.
 */

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .map((w) => NUMBER_WORDS[w] ?? w)
    .join(" ");
}

const NUMBER_WORDS: Record<string, string> = {
  one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10",
  ii: "2", iii: "3", iv: "4",
};

const STOP_WORDS = new Set(["the", "a", "an", "of", "and", "movie", "film"]);

/** Normalized text without filler words, so "the tuner movie" ≈ "Tuner". Falls back to the full text if nothing's left. */
export function coreWords(s: string): string {
  const n = normalize(s);
  const core = n.split(" ").filter((w) => !STOP_WORDS.has(w)).join(" ");
  return core || n;
}

/** Edit distance with swapped letters counted as one typo ("stroy" → "story"), stopping early past `max`. */
export function editDistance(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length];
}

/** How many typos a word of this length may have. */
export function allowedTypos(len: number): number {
  return len <= 3 ? 0 : len <= 5 ? 1 : len <= 9 ? 2 : 3;
}

/** True if a query word loosely matches a target word (typo or prefix). */
export function wordMatches(q: string, t: string): boolean {
  if (t === q || t.startsWith(q)) return true;
  if (q.length >= 4 && t.length >= q.length && editDistance(q, t.slice(0, q.length), allowedTypos(q.length)) <= allowedTypos(q.length)) return true;
  return editDistance(q, t, allowedTypos(q.length)) <= allowedTypos(q.length);
}

/**
 * 0–1 score of how well `query` matches `target`. 1 = exact/contained,
 * otherwise the share of query words found (with typos), squashed slightly
 * so contained matches always win.
 */
export function fuzzyScore(query: string, target: string): number {
  const q = coreWords(query);
  const t = coreWords(target);
  if (!q || !t) return 0;
  if (t === q) return 1;
  if (t.includes(q)) return 0.95 - Math.min(0.2, (t.length - q.length) / 200);
  // Words typed run together ("spiderman") vs. split ("spider man").
  if (t.replace(/ /g, "").includes(q.replace(/ /g, ""))) return 0.9;
  const qw = q.split(" ");
  const tw = t.split(" ");
  // Each query word earns up to 1: exact 1, prefix 0.9, typo 1 - 0.15 per typo.
  let earned = 0;
  const used = new Set<number>();
  for (const w of qw) {
    let best = 0;
    let bestIdx = -1;
    tw.forEach((x, i) => {
      let v = 0;
      if (x === w) v = 1;
      else if (x.startsWith(w) && w.length >= 2) v = 0.9;
      else if (wordMatches(w, x)) v = 1 - 0.15 * editDistance(w, x, allowedTypos(w.length));
      if (v > best) {
        best = v;
        bestIdx = i;
      }
    });
    earned += best;
    if (bestIdx >= 0) used.add(bestIdx);
  }
  if (earned === 0) {
    // Last resort: whole-string typo distance for short titles.
    const d = editDistance(q.replace(/ /g, ""), t.replace(/ /g, ""), allowedTypos(q.length));
    return d <= allowedTypos(q.length) ? 0.6 : 0;
  }
  // Prefer titles where the query covers most of the words ("Tuner" over "Turner & Hooch").
  const coverage = used.size / tw.length;
  return 0.75 * (earned / qw.length) + 0.1 * coverage;
}

/** Rank items by fuzzy score against one or more text fields. */
export function fuzzyRank<T>(items: T[], query: string, fields: (item: T) => string[], min = 0.5): { item: T; score: number }[] {
  return items
    .map((item) => ({ item, score: Math.max(...fields(item).map((f) => fuzzyScore(query, f))) }))
    .filter((x) => x.score >= min)
    .sort((a, b) => b.score - a.score);
}
