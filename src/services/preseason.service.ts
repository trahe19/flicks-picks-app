/**
 * Honest preseason projections for seasons that have already happened.
 *
 * Today's buzz numbers for an old movie already reflect how it did, so they can't stand in for what
 * anyone expected in January. Instead this uses only things known before release (budget, release
 * window, genres, whether it's a sequel), fit on every OTHER season's results, so a season's own
 * outcomes never leak into its projections. Mock drafts show these; grades then use what really scored.
 * SERVER-ONLY.
 */
import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { POOL_LANGUAGE_FILTER } from "@/services/movie.service";

type Row = { id: string; title: string; year: number; month: number; genres: string[]; budget: number | null; points: number | null };

const GENRES = ["Action", "Adventure", "Animation", "Comedy", "Drama", "Family", "Horror", "Science Fiction", "Thriller", "Romance"];
const SEQUEL = /(\b(2|3|4|5|6|7|8|II|III|IV|V)\b|part (two|three|four|\d)|chapter|: )/i;

/** Every movie with a final score, plus pre-release facts. Cached for a day. */
const trainingRows = unstable_cache(
  async (): Promise<Row[]> => {
    const admin = createAdminClient();
    const out: Row[] = [];
    for (let from = 0; from < 20000; from += 1000) {
      const { data } = await admin
        .from("movies")
        .select("id, title, release_date, genres, fantasy_points, movie_stats(budget_usd)")
        .not("fantasy_points", "is", null)
        .or(POOL_LANGUAGE_FILTER)
        .order("id")
        .range(from, from + 999);
      const rows = (data ?? []) as unknown as Array<{
        id: string;
        title: string;
        release_date: string | null;
        genres: string[] | null;
        fantasy_points: number | null;
        movie_stats: { budget_usd: number | null } | Array<{ budget_usd: number | null }> | null;
      }>;
      for (const r of rows) {
        if (!r.release_date) continue;
        const st = Array.isArray(r.movie_stats) ? r.movie_stats[0] : r.movie_stats;
        out.push({
          id: r.id,
          title: r.title,
          year: Number(r.release_date.slice(0, 4)),
          month: Number(r.release_date.slice(5, 7)),
          genres: r.genres ?? [],
          budget: st?.budget_usd ?? null,
          points: r.fantasy_points,
        });
      }
      if (rows.length < 1000) break;
    }
    return out;
  },
  ["preseason-training-v1"],
  { revalidate: 86400 }
);

/** Pre-release features: intercept, budget (log), budget missing, sequel, summer, holiday, genres. */
function features(r: { title: string; month: number; genres: string[]; budget: number | null }, medianBudget: number): number[] {
  const budget = r.budget && r.budget > 0 ? r.budget : medianBudget;
  return [
    1,
    Math.log1p(budget / 1e6),
    r.budget && r.budget > 0 ? 0 : 1,
    SEQUEL.test(r.title) ? 1 : 0,
    r.month >= 5 && r.month <= 7 ? 1 : 0,
    r.month >= 11 ? 1 : 0,
    ...GENRES.map((g) => (r.genres.includes(g) ? 1 : 0)),
  ];
}

/** Ridge regression by the normal equations (tiny feature count, so this is cheap). */
function fit(X: number[][], y: number[], lambda = 2): number[] {
  const k = X[0]?.length ?? 0;
  const A = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => (i === j && i > 0 ? lambda : 0)));
  const b = new Array(k).fill(0);
  X.forEach((x, n) => {
    for (let i = 0; i < k; i++) {
      b[i] += x[i] * y[n];
      for (let j = 0; j < k; j++) A[i][j] += x[i] * x[j];
    }
  });
  // Gaussian elimination with partial pivoting.
  for (let c = 0; c < k; c++) {
    let p = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    [b[c], b[p]] = [b[p], b[c]];
    const d = A[c][c] || 1e-9;
    for (let r = 0; r < k; r++) {
      if (r === c) continue;
      const f = A[r][c] / d;
      for (let j = c; j < k; j++) A[r][j] -= f * A[c][j];
      b[r] -= f * b[c];
    }
  }
  return b.map((v, i) => v / (A[i][i] || 1e-9));
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 50e6;
};

export interface PreseasonInput {
  id: string;
  title: string;
  release_date: string;
  genres: string[];
  budget: number | null;
}

/**
 * Projected FlicksPoints for one season's movies, from a model that never saw that season.
 * Also returns each movie's actual score (null if it hasn't been scored yet).
 */
export async function preseasonProjections(season: number, movies: PreseasonInput[]): Promise<Map<string, { proj: number; actual: number | null }>> {
  const rows = await trainingRows();
  const train = rows.filter((r) => r.year !== season && r.points !== null);
  const out = new Map<string, { proj: number; actual: number | null }>();
  const actual = new Map(rows.map((r) => [r.id, r.points]));
  // Not enough history to fit honestly: keep the caller's own projections, but still report actuals.
  if (train.length < 50) {
    for (const m of movies) out.set(m.id, { proj: NaN, actual: actual.get(m.id) ?? null });
    return out;
  }
  const med = median(train.filter((r) => r.budget).map((r) => r.budget!));
  const w = fit(
    train.map((r) => features(r, med)),
    train.map((r) => Number(r.points))
  );
  for (const m of movies) {
    const x = features({ title: m.title, month: Number(m.release_date.slice(5, 7)), genres: m.genres, budget: m.budget }, med);
    const raw = x.reduce((n, v, i) => n + v * w[i], 0);
    const proj = Number.isFinite(raw) ? Math.max(0, raw) : NaN;
    out.set(m.id, { proj: Math.round(proj * 10) / 10, actual: actual.get(m.id) ?? null });
  }
  return out;
}
