import { createClient } from "@/lib/supabase/server";
import { USE_MOCK, USE_MOCK_SUPPORTING_DATA } from "@/lib/flags";
import { seasonWindow, draftPoolStart } from "@/utils/season";
import type { Movie, MovieWithStats, MovieStats } from "@/types";

async function getMockMovies(): Promise<Movie[]> {
  const data = await import("@/mocks/data/movies.json");
  return data.default as Movie[];
}

async function getMockStats(): Promise<MovieStats[]> {
  const data = await import("@/mocks/data/movie_stats.json");
  return data.default as MovieStats[];
}

export async function getAllMovies(): Promise<Movie[]> {
  if (USE_MOCK_SUPPORTING_DATA) return getMockMovies();
  const supabase = await createClient();
  const { data } = await supabase.from("movies").select("*").order("title");
  return data ?? [];
}

export async function getMovieById(id: string): Promise<Movie | null> {
  if (USE_MOCK_SUPPORTING_DATA) {
    const movies = await getMockMovies();
    return movies.find((m) => m.id === id) ?? null;
  }
  const supabase = await createClient();
  const { data } = await supabase.from("movies").select("*").eq("id", id).single();
  return data;
}

export async function getMovieWithStats(id: string): Promise<MovieWithStats | null> {
  if (USE_MOCK_SUPPORTING_DATA) {
    const [movies, stats] = await Promise.all([getMockMovies(), getMockStats()]);
    const movie = movies.find((m) => m.id === id);
    if (!movie) return null;
    return { ...movie, stats: stats.find((s) => s.movie_id === id) ?? null };
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("movies")
    .select("*, movie_stats(*)")
    .eq("id", id)
    .single();
  return data ? withStats(data as unknown as MovieJoinRow) : null;
}

type MovieJoinRow = Movie & { movie_stats?: MovieStats | MovieStats[] | null };

/** PostgREST returns the movie_stats join as an object or 1-item array; normalize to `stats`. */
export function withStats(row: MovieJoinRow): MovieWithStats {
  const { movie_stats, ...movie } = row;
  const stats = Array.isArray(movie_stats) ? movie_stats[0] ?? null : movie_stats ?? null;
  return { ...movie, stats };
}

/**
 * Draftable movies for a draft: this season's releases from the start of the
 * current month through season end, minus anything already picked in this
 * draft, most anticipated (TMDB popularity) first.
 */
/**
 * Keeps the draftable pool to movies people have heard of:
 *  - English-language (US-focused). Rows synced before original_language existed are null and pass
 *    until the next catalog refresh fills them in.
 *  - Above a TMDB popularity floor, which drops tiny limited releases, concerts and TV specials.
 * Raise or lower POOL_MIN_POPULARITY to tighten or loosen the pool.
 */
export const POOL_MIN_POPULARITY = 3;
/** English-language releases only (no Bollywood, anime, foreign-language films). */
export const POOL_LANGUAGE_FILTER = "original_language.eq.en";
/**
 * Draftable: English-language AND a new US theatrical release. Streaming/TV-only movies and
 * re-releases are marked us_release = "none" and stay out. Not-yet-checked movies (null) count
 * until the hourly job classifies them.
 */
export const POOL_FILTER = "and(original_language.eq.en,or(us_release.is.null,us_release.neq.none))";
/** Upcoming lists: a confirmed US wide release, or a limited one people actually know about. */
export const US_UPCOMING_FILTER = "us_release.eq.wide,and(us_release.eq.limited,popularity.gte.3)";

export async function getDraftPool(draftId: string, seasonYear: number, now: Date = new Date()): Promise<MovieWithStats[]> {
  if (USE_MOCK_SUPPORTING_DATA) {
    const [movies, stats] = await Promise.all([getMockMovies(), getMockStats()]);
    return movies.map((m) => ({ ...m, stats: stats.find((st) => st.movie_id === m.id) ?? null }));
  }
  const supabase = await createClient();
  const { to } = seasonWindow(seasonYear);
  const from = draftPoolStart(seasonYear, now);

  const [{ data: picked }, { data: movies }] = await Promise.all([
    supabase.from("draft_picks").select("movie_id").eq("draft_id", draftId),
    supabase
      .from("movies")
      .select("*, movie_stats(*)")
      .gte("release_date", from)
      .lte("release_date", to)
      .gte("popularity", POOL_MIN_POPULARITY)
      .or(POOL_FILTER)
      .order("popularity", { ascending: false })
      .limit(400),
  ]);
  const pickedIds = new Set((picked ?? []).map((p) => p.movie_id));
  return ((movies ?? []) as unknown as MovieJoinRow[]).filter((m) => !pickedIds.has(m.id)).map(withStats);
}

/** Every movie on a set of rosters, with stats, keyed by roster id. */
export async function getRosterMovies(rosterIds: string[]): Promise<Map<string, MovieWithStats[]>> {
  const result = new Map<string, MovieWithStats[]>();
  if (rosterIds.length === 0 || USE_MOCK_SUPPORTING_DATA) return result;
  const supabase = await createClient();
  const { data } = await supabase
    .from("roster_movies")
    .select("roster_id, movies(*, movie_stats(*))")
    .in("roster_id", rosterIds);
  for (const row of (data ?? []) as unknown as Array<{ roster_id: string; movies: MovieJoinRow | null }>) {
    if (!row.movies) continue;
    const list = result.get(row.roster_id) ?? [];
    list.push(withStats(row.movies));
    result.set(row.roster_id, list);
  }
  for (const list of result.values()) {
    list.sort((a, b) => (a.release_date ?? "").localeCompare(b.release_date ?? ""));
  }
  return result;
}

export async function searchMovies(query: string): Promise<Movie[]> {
  if (USE_MOCK_SUPPORTING_DATA) {
    const movies = await getMockMovies();
    const q = query.toLowerCase();
    return movies.filter((m) => m.title.toLowerCase().includes(q));
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("movies")
    .select("*")
    .ilike("title", `%${query}%`)
    .limit(20);
  return data ?? [];
}

export async function getMoviesNotOnRoster(guildId: string, seasonYear: number): Promise<Movie[]> {
  if (USE_MOCK_SUPPORTING_DATA) {
    const rosterMoviesData = await import("@/mocks/data/roster_movies.json");
    const rostersData = await import("@/mocks/data/rosters.json");
    const movies = await getMockMovies();

    const guildRosterIds = rostersData.default
      .filter((r) => r.guild_id === guildId && r.season_year === seasonYear)
      .map((r) => r.id);

    const draftedMovieIds = rosterMoviesData.default
      .filter((rm) => guildRosterIds.includes(rm.roster_id))
      .map((rm) => rm.movie_id);

    return movies.filter((m) => !draftedMovieIds.includes(m.id));
  }

  const supabase = await createClient();

  const { data: drafted } = await supabase
    .from("roster_movies")
    .select("movie_id, rosters!inner(guild_id, season_year)")
    .eq("rosters.guild_id", guildId)
    .eq("rosters.season_year", seasonYear);

  const draftedIds = (drafted ?? []).map((d) => d.movie_id);

  // Guard: if nothing is drafted yet, return all movies without a broken NOT IN ()
  if (draftedIds.length === 0) {
    const { data } = await supabase.from("movies").select("*").order("release_date");
    return data ?? [];
  }

  const { data } = await supabase
    .from("movies")
    .select("*")
    .not("id", "in", `(${draftedIds.join(",")})`)
    .order("release_date");
  return data ?? [];
}

export async function upsertMovieStats(movieId: string, stats: Partial<MovieStats>): Promise<void> {
  if (USE_MOCK) return;
  const supabase = await createClient();
  await supabase.from("movie_stats").upsert({
    movie_id: movieId,
    award_wins: stats.award_wins ?? 0,
    award_nominations: stats.award_nominations ?? 0,
    box_office_usd: stats.box_office_usd ?? null,
    budget_usd: stats.budget_usd ?? null,
    rt_score: stats.rt_score ?? null,
    meta_score: stats.meta_score ?? null,
    imdb_rating: stats.imdb_rating ?? null,
    audience_score: stats.audience_score ?? null,
    updated_at: new Date().toISOString(),
  });
}

/** Most anticipated upcoming releases that have posters (public — used on the landing page). */
export async function getUpcomingPosterMovies(limit: number): Promise<Movie[]> {
  if (USE_MOCK_SUPPORTING_DATA) return [];
  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await supabase
    .from("movies")
    .select("*")
    .gte("release_date", today)
    .not("poster_url", "is", null)
    .or(POOL_LANGUAGE_FILTER)
    .or(US_UPCOMING_FILTER)
    .order("popularity", { ascending: false })
    .limit(limit);
  return data ?? [];
}
