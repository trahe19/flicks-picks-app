/**
 * "For you": movie picks from what someone rated highly, their Top Four and the genres they lean
 * toward. Seeds are their best-rated movies; each seed pulls TMDB's "people who liked this also
 * liked" list, and candidates that show up for several favorites (and fit their genres) rise.
 * English-language only, nothing they've already rated or marked watched. SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { getGenreMap, getMovieRecommendations, tmdbPosterUrl } from "@/lib/tmdb/client";
import { getTasteProfile } from "@/services/taste.service";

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
  if (!seeds.length) return { picks: await tastePicks(userId, limit), rated: ratings.length };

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

/**
 * Picks before someone has rated favorites: from what they watched, saved, follow
 * (actors/directors, friends) and their genres. Recent, well-liked catalog movies they
 * haven't seen, nudged toward their taste. With no signals at all it's simply the
 * biggest recent movies, so the row is never empty.
 */
async function tastePicks(userId: string, limit: number): Promise<Recommendation[]> {
  const admin = createAdminClient();
  const taste = await getTasteProfile(userId).catch(() => null);
  const since = new Date().getFullYear() - 8;
  const { data } = await admin
    .from("movies")
    .select("id, tmdb_id, title, release_year, poster_url, genres, popularity")
    .eq("original_language", "en")
    .not("poster_url", "is", null)
    .gte("release_year", since)
    .lte("release_date", new Date().toISOString().slice(0, 10))
    .order("popularity", { ascending: false })
    .limit(600);
  type Row = { id: string; tmdb_id: number | null; title: string; release_year: number | null; poster_url: string | null; genres: string[] | null; popularity: number | null };
  const rows = ((data ?? []) as Row[]).filter((m) => m.tmdb_id && !taste?.seen.has(m.id));
  const maxPop = Math.max(1, ...rows.map((m) => Math.log10(1 + Number(m.popularity ?? 0))));
  const friendTop = Math.max(1, ...(taste ? [...taste.friends.values()] : [1]));
  const scored = rows
    .map((m) => {
      const pop = Math.log10(1 + Number(m.popularity ?? 0)) / maxPop;
      const g = taste && m.genres?.length ? m.genres.reduce((n, x) => n + (taste.genres.get(x) ?? 0), 0) / m.genres.length : 0;
      const f = taste ? (taste.friends.get(m.id) ?? 0) / friendTop : 0;
      return { m, total: 0.5 * pop + 0.35 * g + 0.15 * f, friend: (taste?.friends.get(m.id) ?? 0) > 0 };
    })
    .sort((a, b) => b.total - a.total)
    .slice(0, limit);
  return scored.map(({ m, friend }) => ({
    tmdbId: m.tmdb_id!,
    movieId: m.id,
    title: m.title,
    year: m.release_year ? String(m.release_year) : null,
    poster: m.poster_url,
    genres: (m.genres ?? []).slice(0, 2),
    because: friend ? "your friends" : null,
  }));
}
