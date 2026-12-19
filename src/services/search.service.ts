import { createClient } from "@/lib/supabase/server";
import { USE_MOCK_SUPPORTING_DATA } from "@/lib/flags";
import { searchMovies } from "@/services/movie.service";
import { searchHelp } from "@/utils/help-search";
import type { HelpArticle } from "@/content/help";

export interface SearchMovieHit {
  id: string;
  title: string;
  poster_url: string | null;
  release_date: string | null;
}

export interface SearchPersonHit {
  id: string;
  name: string;
  profile_url: string | null;
  /** Their best-known movies in our catalog, with roles. */
  credits: { movieId: string; title: string; role: "actor" | "director" }[];
}

export interface SearchResults {
  movies: SearchMovieHit[];
  people: SearchPersonHit[];
  help: HelpArticle[];
}

/** One search box for the whole site: movies, actors/directors, and rules help. */
export async function searchEverything(query: string): Promise<SearchResults> {
  const q = query.trim();
  if (q.length < 2) return { movies: [], people: [], help: [] };

  const [movies, people] = await Promise.all([findMovies(q), findPeople(q)]);
  return { movies, people, help: searchHelp(q, 3) };
}

async function findMovies(q: string): Promise<SearchMovieHit[]> {
  try {
    const rows = await searchMovies(q);
    return rows.slice(0, 6).map((m) => ({
      id: m.id,
      title: m.title,
      poster_url: m.poster_url ?? null,
      release_date: m.release_date ?? null,
    }));
  } catch {
    return [];
  }
}

async function findPeople(q: string): Promise<SearchPersonHit[]> {
  if (USE_MOCK_SUPPORTING_DATA) return [];
  try {
    // people + movie_credits are public read (RLS select = true).
    const supabase = await createClient();
    const { data: people } = await supabase
      .from("people")
      .select("id, name, profile_url, popularity")
      .ilike("name", `%${q}%`)
      .order("popularity", { ascending: false })
      .limit(4);
    if (!people?.length) return [];

    const { data: credits } = await supabase
      .from("movie_credits")
      .select("person_id, movie_id, role, billing")
      .in("person_id", people.map((p) => p.id));
    const movieIds = [...new Set((credits ?? []).map((c) => c.movie_id))];
    const { data: movies } = movieIds.length
      ? await supabase.from("movies").select("id, title, popularity").in("id", movieIds)
      : { data: [] as { id: string; title: string; popularity: number | null }[] };
    const byId = new Map((movies ?? []).map((m) => [m.id, m]));

    return people.map((p) => ({
      id: p.id,
      name: p.name,
      profile_url: p.profile_url,
      credits: (credits ?? [])
        .filter((c) => c.person_id === p.id && byId.has(c.movie_id))
        .sort((a, b) => (byId.get(b.movie_id)?.popularity ?? 0) - (byId.get(a.movie_id)?.popularity ?? 0))
        .slice(0, 3)
        .map((c) => ({ movieId: c.movie_id, title: byId.get(c.movie_id)!.title, role: c.role as "actor" | "director" })),
    }));
  } catch {
    return [];
  }
}
