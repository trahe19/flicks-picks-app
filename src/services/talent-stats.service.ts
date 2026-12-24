/**
 * Career stat rankings for actors and directors, across every movie we have stats for: average
 * IMDb, Rotten Tomatoes and Metacritic scores, US box office (total and per movie, in today's
 * dollars) and average FlicksPoints. Actors count when billed in the top three; directors always.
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

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const r1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);

const careerStats = unstable_cache(
  async (role: "actor" | "director"): Promise<TalentStatRow[]> => {
    const admin = createAdminClient();
    // Every movie with stats (paged).
    type S = { movie_id: string; imdb_rating: number | null; rt_score: number | null; meta_score: number | null; box_office_usd: number | null; movies: { release_date: string | null; fantasy_points: number | null; original_language: string | null } | null };
    const stats: S[] = [];
    for (let page = 0; page < 40; page++) {
      const { data } = await admin
        .from("movie_stats")
        .select("movie_id, imdb_rating, rt_score, meta_score, box_office_usd, movies!inner(release_date, fantasy_points, original_language)")
        .range(page * 1000, page * 1000 + 999);
      const rows = (data ?? []) as unknown as S[];
      stats.push(...rows);
      if (rows.length < 1000) break;
    }
    const byMovie = new Map(stats.filter((s) => s.movies?.original_language === "en").map((s) => [s.movie_id, s]));
    const ids = [...byMovie.keys()];
    if (!ids.length) return [];

    // Their credits.
    const credits: Array<{ person_id: string; movie_id: string; billing: number }> = [];
    for (let i = 0; i < ids.length; i += 300) {
      const { data } = await admin.from("movie_credits").select("person_id, movie_id, billing").eq("role", role).in("movie_id", ids.slice(i, i + 300));
      credits.push(...((data ?? []) as Array<{ person_id: string; movie_id: string; billing: number }>).filter((c) => role === "director" || c.billing <= 2));
    }
    const per = new Map<string, Set<string>>();
    for (const c of credits) {
      const set = per.get(c.person_id) ?? new Set<string>();
      set.add(c.movie_id);
      per.set(c.person_id, set);
    }
    const personIds = [...per.keys()].filter((p) => (per.get(p)?.size ?? 0) >= 2);
    const people = new Map<string, { name: string; profile_url: string | null }>();
    for (let i = 0; i < personIds.length; i += 500) {
      const { data } = await admin.from("people").select("id, name, profile_url").in("id", personIds.slice(i, i + 500));
      for (const p of data ?? []) people.set(p.id, { name: p.name, profile_url: p.profile_url });
    }

    return personIds
      .filter((id) => people.has(id))
      .map((id) => {
        const ms = [...per.get(id)!].map((m) => byMovie.get(m)!).filter(Boolean);
        const imdbs = ms.map((s) => s.imdb_rating).filter((x): x is number => x !== null).map(Number);
        const rts = ms.map((s) => s.rt_score).filter((x): x is number => x !== null).map(Number);
        const metas = ms.map((s) => s.meta_score).filter((x): x is number => x !== null).map(Number);
        const boxes = ms
          .map((s) => toTodaysDollars(s.box_office_usd === null ? null : Number(s.box_office_usd), s.movies?.release_date ? Number(s.movies.release_date.slice(0, 4)) : null))
          .filter((x): x is number => x !== null && x > 0);
        const pts = ms.map((s) => s.movies?.fantasy_points).filter((x): x is number => x !== null && x !== undefined).map(Number);
        const total = boxes.reduce((a, b) => a + b, 0);
        return {
          id,
          name: people.get(id)!.name,
          profile_url: people.get(id)!.profile_url,
          movies: ms.length,
          imdb: imdbs.length >= MIN_MOVIES ? r1(avg(imdbs)) : null,
          rt: rts.length >= MIN_MOVIES ? Math.round(avg(rts)!) : null,
          meta: metas.length >= MIN_MOVIES ? Math.round(avg(metas)!) : null,
          boxoffice: Math.round(total),
          avgbox: boxes.length >= MIN_MOVIES ? Math.round(total / boxes.length) : null,
          points: pts.length >= MIN_MOVIES ? r1(avg(pts)) : null,
        };
      });
  },
  ["talent-career-stats-v1"],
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
