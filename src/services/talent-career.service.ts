/**
 * Whole careers for actors and directors, so career stat rankings cover every notable movie a
 * person made, not just the ones that happened to be in our catalog.
 *
 * 1. importCareers: for each person (most popular first), read their TMDB filmography and save
 *    every notable English-language movie they led or directed into movies + movie_credits.
 *    TMDB only, so it's cheap. Marks people.career_checked_at / career_movies.
 * 2. loadCareerStats: load box office and reviews (OMDb, daily-limited) for those movies,
 *    most popular people first, so each person's career fills in completely before the next.
 * SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { getGenreMap, getPersonMovieCredits, tmdbPosterUrl, type TmdbPersonMovieCredit } from "@/lib/tmdb/client";
import { mapLimit } from "@/utils/async";
import { refreshMovieStats } from "@/services/catalog.service";

/** A movie counts toward a career once it has this many TMDB votes (skips shorts and obscurities). */
export const NOTABLE_VOTES = 300;
/** Actors: top-3 billed (same depth as the rest of the catalog). */
const LEAD_ORDER = 2;
const SKIP_GENRES = new Set([99, 10770]); // documentary, TV movie

type Credit = TmdbPersonMovieCredit & { original_language?: string; genre_ids?: number[]; overview?: string; backdrop_path?: string | null };

function notable(c: Credit, today: string): boolean {
  return (
    c.original_language === "en" &&
    !!c.release_date &&
    c.release_date <= today &&
    (c.vote_count ?? 0) >= NOTABLE_VOTES &&
    !(c.genre_ids ?? []).some((g) => SKIP_GENRES.has(g))
  );
}

/**
 * Reads the next `batch` people's filmographies (most popular first, people we haven't checked yet)
 * and saves their notable movies and credits. Returns how many people are left.
 */
export async function importCareers(batch = 60): Promise<{ checked: number; movies: number; remaining: number; errors: string[] }> {
  const admin = createAdminClient();
  const { data: people, count } = await admin
    .from("people")
    .select("id, tmdb_id", { count: "exact" })
    .is("career_checked_at", null)
    .order("popularity", { ascending: false })
    .limit(batch);
  if (!people?.length) return { checked: 0, movies: 0, remaining: 0, errors: [] };
  const genres = await getGenreMap();
  const today = new Date().toISOString().slice(0, 10);
  let movies = 0;

  const { errors } = await mapLimit(people, 6, async (p) => {
    const { cast, crew } = await getPersonMovieCredits(p.tmdb_id);
    const acted = (cast as Credit[]).filter((c) => (c.order ?? 99) <= LEAD_ORDER && notable(c, today));
    const directed = (crew as Credit[]).filter((c) => c.job === "Director" && notable(c, today));
    const all = [...new Map([...acted, ...directed].map((c) => [c.id, c])).values()];
    if (all.length) {
      // New movies only: rows we already have keep their confirmed dates and details.
      await admin.from("movies").upsert(
        all.map((m) => ({
          tmdb_id: m.id,
          title: m.title,
          release_date: m.release_date!,
          release_year: Number(m.release_date!.slice(0, 4)),
          poster_url: m.poster_path ? tmdbPosterUrl(m.poster_path, "w342") : null,
          backdrop_url: m.backdrop_path ? tmdbPosterUrl(m.backdrop_path, "w500") : null,
          overview: m.overview || null,
          genres: (m.genre_ids ?? []).map((g) => genres.get(g)).filter((g): g is string => !!g),
          popularity: Math.round((m.popularity ?? 0) * 100) / 100,
          original_language: "en",
          imdb_id: null,
          trailer_url: null,
          runtime_minutes: null,
        })),
        { onConflict: "tmdb_id", ignoreDuplicates: true },
      );
      const { data: rows } = await admin.from("movies").select("id, tmdb_id").in("tmdb_id", all.map((m) => m.id));
      const idOf = new Map((rows ?? []).map((r) => [r.tmdb_id as number, r.id as string]));
      const credits = [
        ...acted.map((c) => ({ movie_id: idOf.get(c.id)!, person_id: p.id, role: "actor" as const, billing: c.order ?? 0 })),
        ...directed.map((c) => ({ movie_id: idOf.get(c.id)!, person_id: p.id, role: "director" as const, billing: 0 })),
      ].filter((c) => c.movie_id);
      const unique = [...new Map(credits.map((c) => [`${c.movie_id}:${c.role}`, c])).values()];
      if (unique.length) await admin.from("movie_credits").upsert(unique, { onConflict: "movie_id,person_id,role", ignoreDuplicates: true });
      movies += unique.length;
    }
    await admin
      .from("people")
      .update({ career_checked_at: new Date().toISOString(), career_movies: all.length })
      .eq("id", p.id);
    return true;
  });
  return {
    checked: people.length - errors.length,
    movies,
    remaining: Math.max(0, (count ?? 0) - people.length),
    errors: errors.slice(0, 3).map((e) => `${e.item.tmdb_id}: ${e.error}`),
  };
}

/**
 * Loads stats for the next `batch` career movies that don't have them, most popular people first
 * (so careers complete one by one). Returns how many are left in the people checked.
 */
export async function loadCareerStats(batch = 25): Promise<{ loaded: number; remaining: number; errors: string[] }> {
  const admin = createAdminClient();
  const today = new Date().toISOString().slice(0, 10);
  const { data: people } = await admin
    .from("people")
    .select("id")
    .not("career_checked_at", "is", null)
    .gt("career_movies", 0)
    .order("popularity", { ascending: false })
    .limit(400);
  const order = (people ?? []).map((p) => p.id as string);
  if (!order.length) return { loaded: 0, remaining: 0, errors: [] };

  const todo: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < order.length && todo.length < 600; i += 100) {
    const ids = order.slice(i, i + 100);
    const { data: credits } = await admin.from("movie_credits").select("person_id, movie_id").in("person_id", ids);
    const movieIds = [...new Set((credits ?? []).map((c) => c.movie_id as string))];
    const missing = new Set<string>();
    for (let j = 0; j < movieIds.length; j += 300) {
      const part = movieIds.slice(j, j + 300);
      const { data } = await admin.from("movies").select("id, release_date, movie_stats(movie_id)").in("id", part).lte("release_date", today);
      type R = { id: string; movie_stats: { movie_id: string } | { movie_id: string }[] | null };
      for (const r of (data ?? []) as unknown as R[]) {
        if (!r.movie_stats || (Array.isArray(r.movie_stats) && !r.movie_stats.length)) missing.add(r.id);
      }
    }
    // Keep the people order: the most popular person's movies first.
    const byPerson = new Map<string, string[]>();
    for (const c of credits ?? []) byPerson.set(c.person_id as string, [...(byPerson.get(c.person_id as string) ?? []), c.movie_id as string]);
    for (const pid of ids) {
      for (const m of byPerson.get(pid) ?? []) {
        if (missing.has(m) && !seen.has(m)) {
          seen.add(m);
          todo.push(m);
        }
      }
    }
  }
  const chunk = todo.slice(0, batch);
  const res = await refreshMovieStats(chunk);
  return { loaded: res.refreshed, remaining: Math.max(0, todo.length - chunk.length), errors: res.errors.slice(0, 3) };
}

/** Everyone's careers, a batch at a time, until done or out of time (daily job). */
export async function importAllCareers(deadline: number): Promise<{ checked: number; remaining: number }> {
  let checked = 0;
  let remaining = 0;
  while (Date.now() < deadline) {
    const r = await importCareers(60);
    checked += r.checked;
    remaining = r.remaining;
    if (!r.checked || !r.remaining) break;
  }
  return { checked, remaining };
}

/** Career movies' stats, a batch at a time, until `max` are loaded, time runs out, or the daily limit hits. */
export async function loadAllCareerStats(max: number, deadline: number): Promise<{ loaded: number; remaining: number }> {
  let loaded = 0;
  let remaining = 0;
  while (loaded < max && Date.now() < deadline) {
    const r = await loadCareerStats(Math.min(25, max - loaded));
    loaded += r.loaded;
    remaining = r.remaining;
    if (r.errors.length && !r.loaded) break; // daily limit reached
    if (!r.remaining || !r.loaded) break;
  }
  return { loaded, remaining };
}
