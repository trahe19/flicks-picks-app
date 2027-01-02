/**
 * Season projections for the Movies page and mock drafts: the upcoming season's movies, and its
 * actors and directors projected from those movies with the game's talent shares. SERVER-ONLY.
 */
import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getProjections } from "@/services/projections.service";
import { SCORING_BILLING_MAX, roleLabel, talentShare, type TalentRole } from "@/utils/talent";

export interface ProjectedPerson {
  /** "actor:<people.id>" / "director:<people.id>" */
  key: string;
  person_id: string;
  role: TalentRole;
  name: string;
  profile_url: string | null;
  points: number;
  /** Their movies in the pool: "Title (Lead)". */
  credits: string[];
  movies: Array<{ movie_id: string; title: string; release_date: string | null; billing: number }>;
  /** Earliest release among their pool movies. */
  first_release: string;
}

type PoolMovie = { id: string; title: string; release_date: string; points: number; actual?: number | null };

/** Actors and directors with a scoring credit on a pool movie, projected from those movies. */
export async function projectTalent(pool: PoolMovie[]): Promise<Array<ProjectedPerson & { actual?: number | null }>> {
  const byId = new Map(pool.map((m) => [m.id, m]));
  const ids = [...byId.keys()];
  const rows: Array<{ movie_id: string; role: TalentRole; billing: number; person_id: string; people: { name: string; profile_url: string | null } | null }> = [];
  const admin = createAdminClient();
  for (let i = 0; i < ids.length; i += 150) {
    const { data } = await admin
      .from("movie_credits")
      .select("movie_id, role, billing, person_id, people(name, profile_url)")
      .in("movie_id", ids.slice(i, i + 150))
      .lte("billing", SCORING_BILLING_MAX);
    rows.push(...((data ?? []) as unknown as typeof rows));
  }
  const people = new Map<string, ProjectedPerson & { actual?: number | null }>();
  for (const r of rows) {
    const m = byId.get(r.movie_id);
    if (!m || !r.people) continue;
    const key = `${r.role}:${r.person_id}`;
    const cur =
      people.get(key) ??
      { key, person_id: r.person_id, role: r.role, name: r.people.name, profile_url: r.people.profile_url, points: 0, actual: m.actual === undefined ? undefined : 0, credits: [], movies: [], first_release: m.release_date };
    const share = talentShare(r.role, r.billing);
    cur.points += m.points * share;
    if (cur.actual !== undefined) cur.actual = (cur.actual ?? 0) + (m.actual ?? m.points) * share;
    cur.credits.push(`${m.title} (${roleLabel(r.role, r.billing)})`);
    cur.movies.push({ movie_id: m.id, title: m.title, release_date: m.release_date, billing: r.billing });
    if (m.release_date < cur.first_release) cur.first_release = m.release_date;
    people.set(key, cur);
  }
  return [...people.values()].map((p) => ({
    ...p,
    points: Math.round(p.points * 10) / 10,
    actual: p.actual == null ? p.actual : Math.round(p.actual * 10) / 10,
  }));
}

/** The season people are drafting for: next year from December on. */
export function upcomingSeason(now = new Date()): number {
  return now.getUTCMonth() + 1 >= 12 ? now.getUTCFullYear() + 1 : now.getUTCFullYear();
}

/** Top projected movies, actors and directors for the upcoming season (cached for an hour). */
export const seasonOutlook = unstable_cache(
  async (season: number, today: string) => {
    const start = today > `${season}-04-01` ? today : `${season}-04-01`;
    const list = await getProjections(start, `${season}-12-31`);
    const movies = list
      .filter((p) => p.points > 0)
      .sort((a, b) => b.points - a.points)
      .map((p) => ({ id: p.movie_id, title: p.title, poster_url: p.poster_url, release_date: p.release_date, points: Math.round(p.points * 10) / 10 }));
    const talent = movies.length ? await projectTalent(movies).catch(() => []) : [];
    const top = (role: TalentRole, n: number) => talent.filter((t) => t.role === role && t.points > 0).sort((a, b) => b.points - a.points).slice(0, n);
    return { season, movies: movies.slice(0, 12), actors: top("actor", 8), directors: top("director", 8) };
  },
  ["season-outlook-v1"],
  { revalidate: 3600 },
);
