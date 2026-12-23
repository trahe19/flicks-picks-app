/**
 * "For you": movie picks from what someone rated highly, their Top Four and the genres they lean
 * toward. Seeds are their best-rated movies; each seed pulls TMDB's "people who liked this also
 * liked" list, and candidates that show up for several favorites (and fit their genres) rise.
 * English-language only, nothing they've already rated or marked watched. SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { getGenreMap, getMovieRecommendations, tmdbPosterUrl } from "@/lib/tmdb/client";

export interface Recommendation {
  tmdbId: number;
  /** Our movie id when it's already in the catalog (link straight to it). */
  movieId: string | null;
  title: string;
  year: string | null;
  poster: string | null;
  genres: string[];
  /** "Because you liked Heat" */
  because: string | null;
}

const MAX_SEEDS = 8;

export async function getRecommendations(userId: string, limit = 18): Promise<{ picks: Recommendation[]; rated: number }> {
  const admin = createAdminClient();
  const [{ data: ratingRows }, { data: topRows }, { data: profile }, { data: watchedRows }] = await Promise.all([
    admin.from("ratings").select("score, movie:movies(id, title, tmdb_id, genres)").eq("user_id", userId).eq("role", "movie").limit(2000),
    admin.from("top_four").select("movie:movies(id, title, tmdb_id, genres)").eq("user_id", userId),
    admin.from("profiles").select("favorite_genre").eq("id", userId).maybeSingle(),
    admin.from("watched").select("movie:movies(tmdb_id)").eq("user_id", userId).limit(5000),
  ]);
  type M = { id: string; title: string; tmdb_id: number | null; genres: string[] | null };
  const ratings = ((ratingRows ?? []) as unknown as Array<{ score: number; movie: M | null }>).filter((r) => r.movie);
  const top = ((topRows ?? []) as unknown as Array<{ movie: M | null }>).map((r) => r.movie).filter((m): m is M => !!m);

  // How much each seed counts: Top Four and 9s count most; anything under 7 isn't a seed.
  const weight = new Map<string, { m: M; w: number }>();
  for (const r of ratings) {
    const s = Number(r.score);
    if (s >= 7) weight.set(r.movie!.id, { m: r.movie!, w: (s - 6) / 4 });
  }
  for (const m of top) weight.set(m.id, { m, w: Math.max(weight.get(m.id)?.w ?? 0, 1.2) });

  // Genre lean: above-average ratings pull a genre up, low ones push it down.
  const mean = ratings.length ? ratings.reduce((a, r) => a + Number(r.score), 0) / ratings.length : 7;
  const lean = new Map<string, number>();
  for (const r of ratings) for (const g of r.movie!.genres ?? []) lean.set(g, (lean.get(g) ?? 0) + (Number(r.score) - mean));
  for (const m of top) for (const g of m.genres ?? []) lean.set(g, (lean.get(g) ?? 0) + 1.5);
  const fav = profile?.favorite_genre?.split(/[,/]/).map((g) => g.trim().toLowerCase()).filter(Boolean) ?? [];
  const maxLean = Math.max(1, ...[...lean.values()].map(Math.abs));

  const seen = new Set(ratings.map((r) => r.movie!.tmdb_id).filter((x): x is number => !!x));
  for (const w of (watchedRows ?? []) as unknown as Array<{ movie: { tmdb_id: number | null } | null }>) if (w.movie?.tmdb_id) seen.add(w.movie.tmdb_id);
  const seeds = [...weight.values()].filter((s) => s.m.tmdb_id).sort((a, b) => b.w - a.w).slice(0, MAX_SEEDS);
  if (!seeds.length) return { picks: [], rated: ratings.length };

  const [genreMap, lists] = await Promise.all([
    getGenreMap().catch(() => new Map<number, string>()),
    Promise.all(seeds.map((s) => getMovieRecommendations(s.m.tmdb_id!).catch(() => []))),
  ]);

  const cands = new Map<number, { r: Awaited<ReturnType<typeof getMovieRecommendations>>[number]; score: number; best: { title: string; pts: number } }>();
  lists.forEach((list, i) => {
    const seed = seeds[i];
    list.forEach((r, rank) => {
      if (r.adult || r.original_language !== "en" || seen.has(r.id) || !r.poster_path || (r.vote_count ?? 0) < 50) return;
      const pts = seed.w * (1 - rank / 25);
      const c = cands.get(r.id) ?? { r, score: 0, best: { title: seed.m.title, pts: 0 } };
      c.score += pts;
      if (pts > c.best.pts) c.best = { title: seed.m.title, pts };
      cands.set(r.id, c);
    });
  });

  const scored = [...cands.values()].map((c) => {
    const genres = c.r.genre_ids.map((g) => genreMap.get(g)).filter((g): g is string => !!g);
    const g = genres.reduce((a, name) => a + (lean.get(name) ?? 0) / maxLean + (fav.includes(name.toLowerCase()) ? 0.5 : 0), 0) / Math.max(1, genres.length);
    const quality = ((c.r.vote_average ?? 6) - 6.5) / 10;
    return { c, genres, total: c.score + 0.6 * g + quality };
  });
  scored.sort((a, b) => b.total - a.total);
  const chosen = scored.slice(0, limit);

  const { data: inCatalog } = await admin.from("movies").select("id, tmdb_id").in("tmdb_id", chosen.map((x) => x.c.r.id));
  const idOf = new Map((inCatalog ?? []).map((m) => [m.tmdb_id as number, m.id as string]));
  return {
    rated: ratings.length,
    picks: chosen.map(({ c, genres }) => ({
      tmdbId: c.r.id,
      movieId: idOf.get(c.r.id) ?? null,
      title: c.r.title,
      year: c.r.release_date?.slice(0, 4) || null,
      poster: c.r.poster_path ? tmdbPosterUrl(c.r.poster_path, "w342") : null,
      genres: genres.slice(0, 2),
      because: c.best.title,
    })),
  };
}
