/** Searching lists of people by name or @username. Pure, for server and browser. */

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/^@/, "").trim();

export interface Searchable {
  name: string;
  username?: string | null;
}

/** How well someone matches: 3 = name or @ starts with it, 2 = a word starts with it, 1 = anywhere, 0 = no. */
export function matchScore(p: Searchable, query: string): number {
  const q = norm(query);
  if (!q) return 1;
  const name = norm(p.name);
  const user = norm(p.username ?? "");
  if (name.startsWith(q) || user.startsWith(q)) return 3;
  if (name.split(/\s+/).some((w) => w.startsWith(q))) return 2;
  if (name.includes(q) || user.includes(q)) return 1;
  return 0;
}

/** The people that match, best matches first (ties keep their original order). */
export function searchPeople<T extends Searchable>(people: T[], query: string): T[] {
  if (!norm(query)) return people;
  return people
    .map((p, i) => ({ p, i, s: matchScore(p, query) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.p);
}
