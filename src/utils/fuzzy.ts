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
    .trim();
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
  const q = normalize(query);
  const t = normalize(target);
  if (!q || !t) return 0;
  if (t === q) return 1;
  if (t.includes(q)) return 0.95 - Math.min(0.2, (t.length - q.length) / 200);
  // Words typed run together ("spiderman") vs. split ("spider man").
  if (t.replace(/ /g, "").includes(q.replace(/ /g, ""))) return 0.9;
  const qw = q.split(" ");
  const tw = t.split(" ");
  let hit = 0;
  for (const w of qw) if (tw.some((x) => wordMatches(w, x))) hit++;
  if (hit === 0) {
    // Last resort: whole-string typo distance for short titles.
    const d = editDistance(q.replace(/ /g, ""), t.replace(/ /g, ""), allowedTypos(q.length));
    return d <= allowedTypos(q.length) ? 0.6 : 0;
  }
  return 0.85 * (hit / qw.length);
}

/** Rank items by fuzzy score against one or more text fields. */
export function fuzzyRank<T>(items: T[], query: string, fields: (item: T) => string[], min = 0.5): { item: T; score: number }[] {
  return items
    .map((item) => ({ item, score: Math.max(...fields(item).map((f) => fuzzyScore(query, f))) }))
    .filter((x) => x.score >= min)
    .sort((a, b) => b.score - a.score);
}
