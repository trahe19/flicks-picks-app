import { createClient } from "@/lib/supabase/server";
import { USE_MOCK, USE_MOCK_SUPPORTING_DATA } from "@/lib/flags";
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
  return data as MovieWithStats | null;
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
