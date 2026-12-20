import { unstable_cache } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fuzzyRank, coreWords } from "@/utils/fuzzy";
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
  /** Shown when nothing matched exactly but something was close ("Did you mean…"). */
  didYouMean?: string;
}

/** One search box for the whole site: movies, actors/directors, and rules help. */
export async function searchEverything(query: string): Promise<SearchResults> {
  const q = query.trim();
  if (q.length < 2) return { movies: [], people: [], help: [] };

  const [movies, people] = await Promise.all([findMovies(q), findPeople(q)]);
  const help = searchHelp(q, 3);
  const top = movies.fuzzy ? movies.hits[0]?.title : people.fuzzy ? people.hits[0]?.name : undefined;
  return { movies: movies.hits, people: people.hits, help, didYouMean: top };
}

// ── Typo-tolerant lookups ───────────────────────────────────────────────────
// Exact "contains" matches come from the database first. If there aren't
// enough, we fuzzy-match against a cached index of titles/names, so
// "opeheimer" still finds Oppenheimer. The index refreshes every 10 minutes.

type MovieIndexRow = SearchMovieHit & { popularity: number };
type PersonIndexRow = { id: string; name: string; profile_url: string | null; popularity: number };

const movieIndex = unstable_cache(
  async (): Promise<MovieIndexRow[]> => {
    const { data } = await createAdminClient()
      .from("movies")
      .select("id, title, poster_url, release_date, popularity")
      .order("popularity", { ascending: false })
      .limit(5000);
    return (data ?? []).map((m) => ({ ...m, popularity: Number(m.popularity ?? 0) }));
  },
  ["search-movie-index"],
  { revalidate: 600 },
);

const peopleIndex = unstable_cache(
  async (): Promise<PersonIndexRow[]> => {
    const { data } = await createAdminClient()
      .from("people")
      .select("id, name, profile_url, popularity")
      .order("popularity", { ascending: false })
      .limit(8000);
    return (data ?? []).map((p) => ({ ...p, popularity: Number(p.popularity ?? 0) }));
  },
  ["search-people-index"],
  { revalidate: 600 },
);

const canUseIndex = () => !USE_MOCK_SUPPORTING_DATA && !!process.env.SUPABASE_SERVICE_ROLE_KEY;

/** Popular things win ties, so "dune" ranks the big release over an obscure one. */
function rankWithPopularity<T extends { popularity: number }>(ranked: { item: T; score: number }[]): T[] {
  return ranked.sort((a, b) => b.score - a.score || b.item.popularity - a.item.popularity).map((r) => r.item);
}

async function findMovies(q: string): Promise<{ hits: SearchMovieHit[]; fuzzy: boolean }> {
  try {
    // Try the words people actually mean: "the tuner" → "tuner".
    const core = coreWords(q);
    const exact = (await searchMovies(core.length >= 2 ? core : q)).slice(0, 6).map((m) => ({
      id: m.id,
      title: m.title,
      poster_url: m.poster_url ?? null,
      release_date: m.release_date ?? null,
    }));
    if (exact.length >= 6 || !canUseIndex()) return { hits: exact, fuzzy: false };
    const seen = new Set(exact.map((m) => m.id));
    const close = rankWithPopularity(fuzzyRank(await movieIndex(), q, (m) => [m.title]))
      .filter((m) => !seen.has(m.id))
      .slice(0, 6 - exact.length)
      .map((m) => ({ id: m.id, title: m.title, poster_url: m.poster_url, release_date: m.release_date }));
    return { hits: [...exact, ...close], fuzzy: exact.length === 0 && close.length > 0 };
  } catch {
    return { hits: [], fuzzy: false };
  }
}

async function findPeople(q: string): Promise<{ hits: SearchPersonHit[]; fuzzy: boolean }> {
  if (USE_MOCK_SUPPORTING_DATA) return { hits: [], fuzzy: false };
  try {
    // people + movie_credits are public read (RLS select = true).
    const supabase = await createClient();
    const { data: exact } = await supabase
      .from("people")
      .select("id, name, profile_url, popularity")
      .ilike("name", `%${q.trim()}%`)
      .order("popularity", { ascending: false })
      .limit(4);
    let people: PersonIndexRow[] = (exact ?? []).map((p) => ({ ...p, popularity: Number(p.popularity ?? 0) }));
    let fuzzy = false;
    if (people.length < 4 && canUseIndex()) {
      const seen = new Set(people.map((p) => p.id));
      const close = rankWithPopularity(fuzzyRank(await peopleIndex(), q, (p) => [p.name], 0.6)).filter((p) => !seen.has(p.id));
      fuzzy = people.length === 0 && close.length > 0;
      people = [...people, ...close].slice(0, 4);
    }
    if (!people.length) return { hits: [], fuzzy: false };

    const { data: credits } = await supabase
      .from("movie_credits")
      .select("person_id, movie_id, role, billing")
      .in("person_id", people.map((p) => p.id));
    const movieIds = [...new Set((credits ?? []).map((c) => c.movie_id))];
    const { data: movies } = movieIds.length
      ? await supabase.from("movies").select("id, title, popularity").in("id", movieIds)
      : { data: [] as { id: string; title: string; popularity: number | null }[] };
    const byId = new Map((movies ?? []).map((m) => [m.id, m]));

    const hits = people.map((p) => ({
      id: p.id,
      name: p.name,
      profile_url: p.profile_url,
      credits: (credits ?? [])
        .filter((c) => c.person_id === p.id && byId.has(c.movie_id))
        .sort((a, b) => (byId.get(b.movie_id)?.popularity ?? 0) - (byId.get(a.movie_id)?.popularity ?? 0))
        .slice(0, 3)
        .map((c) => ({ movieId: c.movie_id, title: byId.get(c.movie_id)!.title, role: c.role as "actor" | "director" })),
    }));
    return { hits, fuzzy };
  } catch {
    return { hits: [], fuzzy: false };
  }
}
