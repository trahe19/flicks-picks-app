/**
 * Projections: expected fantasy points for upcoming movies (and their talent).
 *
 * Model (kept simple and explainable):
 *  • Base: buzz (TMDB popularity) scaled to points by fitting last season's real 4-week scores.
 *  • Genre: some genres beat or miss their buzz (horror's profit, animation's legs); shrunk toward 1.
 *  • Budget: big budgets put profit at risk; small ones have upside.
 *  • Crowding: other big movies opening the same weekend.
 * The number is free; the "why" is Premium. SERVER-ONLY.
 */
import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { POOL_LANGUAGE_FILTER, POOL_MIN_POPULARITY } from "@/services/movie.service";
import { moviePoints } from "@/utils/scoring-rules";
import { movieValue } from "@/utils/challenge";
import { talentShare, SCORING_BILLING_MAX, type TalentRole } from "@/utils/talent";

export interface Projection {
  movie_id: string;
  title: string;
  poster_url: string | null;
  release_date: string;
  genres: string[];
  points: number;
  rank: number;
  why: string[];
  /** Multiplier vs. buzz alone (above 1 = projected to beat its hype). */
  edge: number;
}

interface Model {
  k: number;
  genre: Record<string, { factor: number; n: number }>;
  samples: number;
}

const DEFAULT_K = 4;

const fitModel = unstable_cache(
  async (): Promise<Model> => {
    const admin = createAdminClient();
    const since = new Date(Date.now() - 480 * 86_400_000).toISOString().slice(0, 10);
    const { data } = await admin
      .from("movie_window_stats")
      .select("box_office_usd, budget_usd, rt_score, meta_score, imdb_rating, audience_score, movies!inner(popularity, genres, release_date, original_language)")
      .gte("movies.release_date", since)
      .eq("movies.original_language", "en")
      .limit(1000);
    type R = {
      box_office_usd: number | null;
      budget_usd: number | null;
      rt_score: number | null;
      meta_score: number | null;
      imdb_rating: number | null;
      audience_score: number | null;
      movies: { popularity: number | null; genres: string[] | null };
    };
    const rows = ((data ?? []) as unknown as R[])
      .map((r) => ({ pts: moviePoints(r, true).total, v: movieValue(Number(r.movies.popularity ?? 0)), genres: r.movies.genres ?? [] }))
      .filter((r) => r.v > 0);
    if (rows.length < 10) return { k: DEFAULT_K, genre: {}, samples: rows.length };
    const k = rows.reduce((n, r) => n + r.pts * r.v, 0) / rows.reduce((n, r) => n + r.v * r.v, 0);
    const acc: Record<string, { sum: number; n: number }> = {};
    for (const r of rows) {
      const ratio = r.pts / Math.max(1e-6, k * r.v);
      for (const g of r.genres) {
        acc[g] = acc[g] ?? { sum: 0, n: 0 };
        acc[g].sum += Math.min(3, ratio);
        acc[g].n++;
      }
    }
    const genre: Model["genre"] = {};
    for (const [g, a] of Object.entries(acc)) {
      const raw = a.sum / a.n;
      const shrunk = (raw * a.n + 1 * 8) / (a.n + 8); // pull toward 1 until there's real evidence
      genre[g] = { factor: Math.min(1.3, Math.max(0.75, shrunk)), n: a.n };
    }
    return { k, genre, samples: rows.length };
  },
  ["projection-model-v1"],
  { revalidate: 6 * 3600 }
);

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Projections for upcoming English-language releases between two dates (inclusive). */
export async function getProjections(from: string, to: string): Promise<Projection[]> {
  const admin = createAdminClient();
  const [model, { data }] = await Promise.all([
    fitModel(),
    admin
      .from("movies")
      .select("id, title, poster_url, release_date, genres, popularity, movie_stats(budget_usd)")
      .gte("release_date", from)
      .lte("release_date", to)
      .gte("popularity", POOL_MIN_POPULARITY)
      .or(POOL_LANGUAGE_FILTER)
      .order("popularity", { ascending: false })
      .limit(200),
  ]);
  type M = {
    id: string;
    title: string;
    poster_url: string | null;
    release_date: string;
    genres: string[] | null;
    popularity: number | null;
    movie_stats: { budget_usd: number | null } | Array<{ budget_usd: number | null }> | null;
  };
  const movies = (data ?? []) as unknown as M[];
  const bigCutoff = [...movies].map((m) => Number(m.popularity ?? 0)).sort((a, b) => b - a)[Math.min(9, movies.length - 1)] ?? Infinity;
  const days = (a: string, b: string) => Math.abs(new Date(a).getTime() - new Date(b).getTime()) / 86_400_000;

  const out = movies.map((m) => {
    const pop = Number(m.popularity ?? 0);
    const base = model.k * movieValue(pop);
    const why: string[] = [];
    // Genre
    const gs = (m.genres ?? []).map((g) => ({ g, f: model.genre[g] })).filter((x) => x.f && x.f.n >= 3);
    const genreF = gs.length ? gs.reduce((n, x) => n + x.f!.factor, 0) / gs.length : 1;
    const strongest = [...gs].sort((a, b) => Math.abs(b.f!.factor - 1) - Math.abs(a.f!.factor - 1))[0];
    if (strongest && Math.abs(strongest.f!.factor - 1) >= 0.05) {
      why.push(
        strongest.f!.factor > 1
          ? `${strongest.g} movies have scored above their buzz lately (${strongest.f!.n} recent releases).`
          : `${strongest.g} movies have scored below their buzz lately (${strongest.f!.n} recent releases).`
      );
    }
    // Budget
    const st = Array.isArray(m.movie_stats) ? m.movie_stats[0] : m.movie_stats;
    const budget = st?.budget_usd ?? null;
    let budgetF = 1;
    if (budget && budget >= 150e6) {
      budgetF = 0.94;
      why.push(`A $${Math.round(budget / 1e6)}M budget makes profit hard to earn in 4 weeks.`);
    } else if (budget && budget <= 25e6) {
      budgetF = 1.06;
      why.push(`A small $${Math.round(budget / 1e6)}M budget gives it real profit upside.`);
    }
    // Crowding
    const rivals = movies.filter((o) => o.id !== m.id && Number(o.popularity ?? 0) >= bigCutoff && days(o.release_date, m.release_date) <= 3);
    const crowdF = Math.max(0.85, 1 - 0.04 * rivals.length);
    if (rivals.length) why.push(`Opens against ${rivals.slice(0, 2).map((r) => r.title).join(" and ")}${rivals.length > 2 ? ` and ${rivals.length - 2} more` : ""}.`);
    const edge = genreF * budgetF * crowdF;
    return {
      movie_id: m.id,
      title: m.title,
      poster_url: m.poster_url,
      release_date: m.release_date,
      genres: m.genres ?? [],
      points: r1(base * edge),
      rank: 0,
      edge: Math.round(edge * 100) / 100,
      why,
      pop,
    };
  });
  out.sort((a, b) => b.points - a.points);
  const buzzRank = new Map([...out].sort((a, b) => b.pop - a.pop).map((p, i) => [p.movie_id, i + 1]));
  return out.map((p, i) => {
    const br = buzzRank.get(p.movie_id)!;
    const why = [`#${br} in buzz for this window, projected #${i + 1} in points.`, ...p.why];
    return { movie_id: p.movie_id, title: p.title, poster_url: p.poster_url, release_date: p.release_date, genres: p.genres, points: p.points, rank: i + 1, edge: p.edge, why };
  });
}

/** Projected points for specific movies (any date), keyed by movie id. */
export async function projectMovies(movieIds: string[]): Promise<Map<string, number>> {
  if (!movieIds.length) return new Map();
  const admin = createAdminClient();
  const [model, { data }] = await Promise.all([fitModel(), admin.from("movies").select("id, popularity, genres").in("id", movieIds)]);
  return new Map(
    (data ?? []).map((m) => {
      const gs = (m.genres ?? []).map((g: string) => model.genre[g]).filter((f: { factor: number; n: number } | undefined) => f && f.n >= 3) as Array<{ factor: number }>;
      const gf = gs.length ? gs.reduce((n, f) => n + f.factor, 0) / gs.length : 1;
      return [m.id, r1(model.k * movieValue(Number(m.popularity ?? 0)) * gf)];
    })
  );
}

/** Projected points for talent from their scoring credits releasing after `from`, keyed "role:personId". */
export async function projectTalent(people: Array<{ person_id: string; role: TalentRole }>, from: string, to: string): Promise<Map<string, number>> {
  if (!people.length) return new Map();
  const admin = createAdminClient();
  const { data } = await admin
    .from("movie_credits")
    .select("person_id, role, billing, movie_id, movies!inner(release_date, original_language)")
    .in("person_id", [...new Set(people.map((p) => p.person_id))])
    .lte("billing", SCORING_BILLING_MAX)
    .gte("movies.release_date", from)
    .lte("movies.release_date", to)
    .eq("movies.original_language", "en");
  type C = { person_id: string; role: TalentRole; billing: number; movie_id: string };
  const credits = (data ?? []) as unknown as C[];
  const mp = await projectMovies([...new Set(credits.map((c) => c.movie_id))]);
  const out = new Map<string, number>();
  for (const c of credits) {
    const key = `${c.role}:${c.person_id}`;
    if (!people.some((p) => `${p.role}:${p.person_id}` === key)) continue;
    out.set(key, r1((out.get(key) ?? 0) + talentShare(c.role, c.billing) * (mp.get(c.movie_id) ?? 0)));
  }
  return out;
}
