/**
 * Career stat rankings for actors and directors across their whole filmography (every notable
 * English-language movie they led or directed, loaded by talent-career.service): average IMDb,
 * Rotten Tomatoes and Metacritic scores, US box office (total and per movie, in today's dollars)
 * and average FlicksPoints. People are ranked once at least half their movies (and 4 or more) have stats.
 * Cached for an hour. SERVER-ONLY.
 */
import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { toTodaysDollars } from "@/utils/inflation";

export type TalentSort = "imdb" | "rt" | "meta" | "boxoffice" | "avgbox" | "points" | "movies";
export const TALENT_SORTS: Array<{ key: TalentSort; label: string }> = [
  { key: "imdb", label: "Avg IMDb" },
  { key: "rt", label: "Avg Rotten Tomatoes" },
  { key: "meta", label: "Avg Metacritic" },
  { key: "boxoffice", label: "Total box office" },
  { key: "avgbox", label: "Box office per movie" },
  { key: "points", label: "Avg FlicksPoints" },
  { key: "movies", label: "Most movies" },
];

export interface TalentStatRow {
  id: string;
  name: string;
  profile_url: string | null;
  movies: number;
  /** How many of those have stats so far (the averages are over these). */
  rated: number;
  imdb: number | null;
  rt: number | null;
  meta: number | null;
  /** US box office in today's dollars. */
  boxoffice: number;
  avgbox: number | null;
  points: number | null;
}

/** A score average needs at least this many movies with that score. */
export const MIN_MOVIES = 3;
/** Share of a career's movies that need stats before the person is ranked. */
const COVERAGE = 0.5;
/** And at least this many of their movies need stats. */
const MIN_RATED = 4;

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const r1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);

const careerStats = unstable_cache(
  async (role: "actor" | "director"): Promise<TalentStatRow[]> => {
    const admin = createAdminClient();
    const today = new Date().toISOString().slice(0, 10);
    // Only people whose whole filmography is loaded (see talent-career.service).
    const people = new Map<string, { name: string; profile_url: string | null }>();
    for (let page = 0; page < 20; page++) {
      const { data } = await admin
        .from("people")
        .select("id, name, profile_url")
        .not("career_checked_at", "is", null)
        .gte("career_movies", MIN_MOVIES)
        .range(page * 1000, page * 1000 + 999);
      for (const p of data ?? []) people.set(p.id, { name: p.name, profile_url: p.profile_url });
      if ((data ?? []).length < 1000) break;
    }
    const personIds = [...people.keys()];
    if (!personIds.length) return [];

    const credits: Array<{ person_id: string; movie_id: string }> = [];
    for (let i = 0; i < personIds.length; i += 200) {
      const { data } = await admin.from("movie_credits").select("person_id, movie_id, billing").eq("role", role).in("person_id", personIds.slice(i, i + 200));
      credits.push(...((data ?? []) as Array<{ person_id: string; movie_id: string; billing: number }>).filter((c) => role === "director" || c.billing <= 2));
    }
    // Their movies (released, English) and stats.
    type M = { id: string; release_date: string | null; fantasy_points: number | null; original_language: string | null; movie_stats: S | S[] | null };
    type S = { imdb_rating: number | null; rt_score: number | null; meta_score: number | null; box_office_usd: number | null };
    const movieIds = [...new Set(credits.map((c) => c.movie_id))];
    const movies = new Map<string, { year: number | null; points: number | null; stats: S | null }>();
    for (let i = 0; i < movieIds.length; i += 300) {
      const { data } = await admin
        .from("movies")
        .select("id, release_date, fantasy_points, original_language, movie_stats(imdb_rating, rt_score, meta_score, box_office_usd)")
        .in("id", movieIds.slice(i, i + 300))
        .lte("release_date", today);
      for (const m of (data ?? []) as unknown as M[]) {
        if (m.original_language && m.original_language !== "en") continue;
        const st = Array.isArray(m.movie_stats) ? (m.movie_stats[0] ?? null) : m.movie_stats;
        movies.set(m.id, { year: m.release_date ? Number(m.release_date.slice(0, 4)) : null, points: m.fantasy_points, stats: st });
      }
    }
    const per = new Map<string, Set<string>>();
    for (const c of credits) {
      if (!movies.has(c.movie_id)) continue;
      const set = per.get(c.person_id) ?? new Set<string>();
      set.add(c.movie_id);
      per.set(c.person_id, set);
    }

    const rows: TalentStatRow[] = [];
    for (const [id, set] of per) {
      const all = [...set].map((m) => movies.get(m)!);
      const ms = all.filter((m) => m.stats);
      // Rank someone only once (nearly) their whole career has stats.
      if (all.length < MIN_MOVIES || ms.length < MIN_RATED || ms.length / all.length < COVERAGE) continue;
      const nums = (f: (s: S) => number | null) => ms.map((m) => f(m.stats!)).filter((x): x is number => x !== null && x !== undefined).map(Number);
      const imdbs = nums((s) => s.imdb_rating);
      const rts = nums((s) => s.rt_score);
      const metas = nums((s) => s.meta_score);
      const boxes = ms
        .map((m) => toTodaysDollars(m.stats!.box_office_usd === null ? null : Number(m.stats!.box_office_usd), m.year))
        .filter((x): x is number => x !== null && x > 0);
      const pts = ms.map((m) => m.points).filter((x): x is number => x !== null && x !== undefined).map(Number);
      const total = boxes.reduce((a, b) => a + b, 0);
      rows.push({
        id,
        name: people.get(id)!.name,
        profile_url: people.get(id)!.profile_url,
        movies: all.length,
        rated: ms.length,
        imdb: imdbs.length >= MIN_MOVIES ? r1(avg(imdbs)) : null,
        rt: rts.length >= MIN_MOVIES ? Math.round(avg(rts)!) : null,
        meta: metas.length >= MIN_MOVIES ? Math.round(avg(metas)!) : null,
        boxoffice: Math.round(total),
        avgbox: boxes.length >= MIN_MOVIES ? Math.round(total / boxes.length) : null,
        points: pts.length >= MIN_MOVIES ? r1(avg(pts)) : null,
      });
    }
    return rows;
  },
  ["talent-career-stats-v3"],
  { revalidate: 3600 },
);

/** Actors or directors ranked by a career stat (people without enough movies for that stat are left out). */
export async function getTalentStats(role: "actor" | "director", sort: TalentSort, limit = 100): Promise<TalentStatRow[]> {
  const rows = await careerStats(role).catch(() => [] as TalentStatRow[]);
  const val = (r: TalentStatRow): number | null => (sort === "movies" ? r.movies : sort === "boxoffice" ? (r.boxoffice > 0 ? r.boxoffice : null) : r[sort]);
  return rows
    .filter((r) => val(r) !== null && (sort !== "movies" || r.movies >= MIN_MOVIES))
    .sort((a, b) => (val(b) ?? 0) - (val(a) ?? 0) || b.movies - a.movies)
    .slice(0, limit);
}

/** Anyone in the catalog whose name matches (for a search that isn't in the current ranking). */
export async function searchTalent(q: string, limit = 48): Promise<Array<{ id: string; name: string; profile_url: string | null }>> {
  const term = q.trim().replace(/[%_,()]/g, " ").trim();
  if (term.length < 2) return [];
  const { data } = await createAdminClient().from("people").select("id, name, profile_url").ilike("name", `%${term}%`).order("popularity", { ascending: false }).limit(limit);
  return (data ?? []) as Array<{ id: string; name: string; profile_url: string | null }>;
}

/** How many people have enough of their career loaded to be ranked. */
export async function careerRankedCount(role: "actor" | "director"): Promise<number> {
  return (await careerStats(role).catch(() => [] as TalentStatRow[])).length;
}
