import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { userSearchFilter } from "@/utils/user-search";
import { fuzzyRank, fuzzyScore, coreWords } from "@/utils/fuzzy";
import { USE_MOCK_SUPPORTING_DATA } from "@/lib/flags";
import { searchMovies } from "@/services/movie.service";
import { searchHelp } from "@/utils/help-search";
import { searchMovies as tmdbSearchMovies, searchPeople as tmdbSearchPeople, tmdbPosterUrl, tmdbProfileUrl } from "@/lib/tmdb/client";
import type { HelpArticle } from "@/content/help";

export interface SearchMovieHit {
  id: string;
  title: string;
  poster_url: string | null;
  release_date: string | null;
  /** Where the result goes: our movie page, or /film/<tmdbId> for movies not in a pool yet. */
  href: string;
  /** True for movies found on TMDB that aren't in our catalog yet. */
  outsidePool?: boolean;
}

export interface SearchPersonHit {
  id: string;
  name: string;
  profile_url: string | null;
  href: string;
  /** Upcoming movies first, then their best-known ones. */
  credits: { href: string; title: string; role: "actor" | "director"; date: string | null }[];
}

export interface SearchStudioHit {
  name: string;
  upcoming: SearchMovieHit[];
}

/** A FlicksPicks member (by name or @username). */
export interface SearchUserHit {
  id: string;
  name: string;
  username: string | null;
  avatar_url: string | null;
  href: string;
}

export interface SearchResults {
  movies: SearchMovieHit[];
  users: SearchUserHit[];
  people: SearchPersonHit[];
  studios: SearchStudioHit[];
  help: HelpArticle[];
  /** Shown when nothing matched exactly but something was close ("Showing results for…"). */
  didYouMean?: string;
}

const EMPTY: SearchResults = { movies: [], users: [], people: [], studios: [], help: [] };

/** Members whose name or @username matches. */
async function findUsers(raw: string): Promise<SearchUserHit[]> {
  const filter = userSearchFilter(raw);
  if (!filter || !process.env.SUPABASE_SERVICE_ROLE_KEY) return [];
  // username isn't in the generated types yet.
  const db = createAdminClient() as unknown as { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
  const { data } = await db.from("profiles").select("id, display_name, username, avatar_url").or(filter).eq("is_bot", false).limit(6);
  return ((data ?? []) as Array<{ id: string; display_name: string; username: string | null; avatar_url: string | null }>).map((p) => ({
    id: p.id,
    name: p.display_name,
    username: p.username,
    avatar_url: p.avatar_url,
    href: `/u/${p.id}`,
  }));
}

/**
 * Turns natural phrases into what to look for:
 * "upcoming movies by A24" → studio or person "A24"; "movies with zendaya" → person;
 * "directed by greta gerwig" → person. Plain queries search everything.
 */
export function parseQuery(raw: string): { text: string; intent: "studio-or-person" | "person" | null } {
  const q = raw.trim().replace(/\s+/g, " ");
  const dir = /^(?:(?:new|upcoming)\s+)?(?:movies?|films?)?\s*directed by\s+(.+)$/i.exec(q);
  if (dir) return { text: dir[1], intent: "person" };
  const by = /^(?:(?:new|upcoming|future|latest)\s+)?(?:movies?|films?)?\s*(?:by|from)\s+(.+)$/i.exec(q);
  if (by) return { text: by[1], intent: "studio-or-person" };
  const withP = /^(?:(?:new|upcoming)\s+)?(?:movies?|films?)?\s*(?:with|starring|featuring)\s+(.+)$/i.exec(q);
  if (withP) return { text: withP[1], intent: "person" };
  return { text: q, intent: null };
}

/** One search box for the whole site: movies, people, studios, and rules help. Typo-tolerant. */
export async function searchEverything(query: string): Promise<SearchResults> {
  const raw = query.trim();
  if (raw.length < 2) return EMPTY;
  const { text, intent } = parseQuery(raw);

  const [movies, people, studios, users] = await Promise.all([
    intent ? Promise.resolve({ hits: [] as SearchMovieHit[], fuzzy: false }) : findMovies(text),
    findPeople(text),
    intent === "person" ? Promise.resolve([] as SearchStudioHit[]) : findStudios(text),
    intent ? Promise.resolve([] as SearchUserHit[]) : findUsers(raw).catch(() => []),
  ]);
  const help = intent ? [] : searchHelp(raw, 3);
  // Only say "showing results for…" when nothing matched what was typed. A clean movie
  // match ("dune") shouldn't be second-guessed by a close-ish person ("Dane DeHaan").
  const movieMatched = movies.hits.length > 0 && !movies.fuzzy;
  const personMatched = people.hits.length > 0 && !people.fuzzy;
  const top = movieMatched || personMatched ? undefined : movies.fuzzy ? movies.hits[0]?.title : people.fuzzy ? people.hits[0]?.name : undefined;
  // "dune" is a movie: don't pad results with look-alike names (Dane DeHaan, Kirsten Dunst).
  const peopleHits = movieMatched && people.fuzzy ? [] : people.hits;
  return { movies: movies.hits, users, people: peopleHits, studios, help, didYouMean: top };
}

// ── Indexes (cached 10 min) ─────────────────────────────────────────────────

type MovieIndexRow = {
  id: string;
  tmdb_id: number | null;
  title: string;
  poster_url: string | null;
  release_date: string | null;
  studio: string | null;
  popularity: number;
};
type PersonIndexRow = { id: string; tmdb_id: number | null; name: string; profile_url: string | null; popularity: number };

const movieIndex = unstable_cache(
  async (): Promise<MovieIndexRow[]> => {
    const { data } = await createAdminClient()
      .from("movies")
      .select("id, tmdb_id, title, poster_url, release_date, studio, popularity")
      .order("popularity", { ascending: false })
      .limit(5000);
    return (data ?? []).map((m) => ({ ...m, studio: m.studio ?? null, popularity: Number(m.popularity ?? 0) }));
  },
  ["search-movie-index-v2"],
  { revalidate: 600 },
);

const peopleIndex = unstable_cache(
  async (): Promise<PersonIndexRow[]> => {
    const { data } = await createAdminClient()
      .from("people")
      .select("id, tmdb_id, name, profile_url, popularity")
      .order("popularity", { ascending: false })
      .limit(8000);
    return (data ?? []).map((p) => ({ ...p, popularity: Number(p.popularity ?? 0) }));
  },
  ["search-people-index-v2"],
  { revalidate: 600 },
);

const canUseIndex = () => !USE_MOCK_SUPPORTING_DATA && !!process.env.SUPABASE_SERVICE_ROLE_KEY;
const canUseTmdb = () => !USE_MOCK_SUPPORTING_DATA && !!process.env.TMDB_TOKEN;
const today = () => new Date().toISOString().slice(0, 10);

/** Popular things win ties, so "dune" ranks the big release over an obscure one. */
function rankWithPopularity<T extends { popularity: number }>(ranked: { item: T; score: number }[]): T[] {
  return ranked.sort((a, b) => b.score - a.score || b.item.popularity - a.item.popularity).map((r) => r.item);
}

const ourMovieHit = (m: { id: string; title: string; poster_url: string | null; release_date: string | null }): SearchMovieHit => ({
  id: m.id,
  title: m.title,
  poster_url: m.poster_url ?? null,
  release_date: m.release_date ?? null,
  href: `/movies/${m.id}`,
});

// ── Movies ──────────────────────────────────────────────────────────────────

/**
 * How likely someone typing a title means this movie: mostly how well the title matches,
 * then how popular it is, then how recent. So "dune" gives Dune: Part Three / Part Two
 * before the 1984 Dune, and a typo still finds the big movie. Popularity is TMDB's
 * (0 to a few hundred), log-scaled so one blockbuster doesn't drown out exact matches.
 */
function movieRank(text: number, popularity: number, releaseDate: string | null): number {
  const pop = Math.min(1, Math.log10(1 + Math.max(0, popularity)) / Math.log10(1 + 150));
  const year = releaseDate ? Number(releaseDate.slice(0, 4)) : NaN;
  const age = Number.isFinite(year) ? new Date().getFullYear() - year : 15;
  const recency = age <= 2 ? 1 : Math.max(0, 1 - (age - 2) / 25);
  return text * 0.6 + pop * 0.25 + recency * 0.15;
}

type MovieCandidate = { hit: SearchMovieHit; text: number; rank: number; tmdbId: number | null };

async function findMovies(q: string): Promise<{ hits: SearchMovieHit[]; fuzzy: boolean }> {
  try {
    // Try the words people actually mean: "the tuner" → "tuner".
    const core = coreWords(q);
    const term = core.length >= 2 ? core : q;
    const index = canUseIndex() ? await movieIndex() : [];
    const byTmdb = new Map(index.filter((m) => m.tmdb_id).map((m) => [m.tmdb_id!, m]));
    const byId = new Map(index.map((m) => [m.id, m]));

    const [exact, tmdb] = await Promise.all([
      searchMovies(term).catch(() => []),
      canUseTmdb() ? tmdbSearchMovies(term).catch(() => []) : Promise.resolve([]),
    ]);

    const candidates = new Map<string, MovieCandidate>();
    const add = (c: MovieCandidate) => {
      const prev = candidates.get(c.hit.id);
      if (!prev || c.rank > prev.rank) candidates.set(c.hit.id, c);
    };
    const addOurs = (m: { id: string; title: string; poster_url: string | null; release_date: string | null; tmdb_id?: number | null }, popularity: number) => {
      const text = fuzzyScore(q, m.title);
      if (text < 0.45) return;
      add({ hit: ourMovieHit(m), text, rank: movieRank(text, popularity, m.release_date), tmdbId: m.tmdb_id ?? null });
    };

    for (const m of exact) addOurs(m, Number(byId.get(m.id)?.popularity ?? (m as { popularity?: number }).popularity ?? 0));
    for (const { item } of fuzzyRank(index, q, (m) => [m.title], 0.45).slice(0, 30)) addOurs(item, item.popularity);

    // TMDB covers everything else (older films, far-off releases). If we already track it, use our page.
    for (const t of tmdb.slice(0, 12)) {
      const mine = byTmdb.get(t.id);
      if (mine) {
        addOurs(mine, Math.max(mine.popularity, t.popularity ?? 0));
        continue;
      }
      // Skip obscure entries (no poster or almost no votes): shorts, featurettes, placeholders.
      const text = fuzzyScore(q, t.title);
      if (text < 0.45 || !t.poster_path || (t.vote_count ?? 0) < 20) continue;
      add({
        hit: {
          id: `tmdb-${t.id}`,
          title: t.title,
          poster_url: t.poster_path ? tmdbPosterUrl(t.poster_path, "w185") : null,
          release_date: t.release_date || null,
          href: `/film/${t.id}`,
          outsidePool: true,
        },
        text,
        rank: movieRank(text, t.popularity ?? 0, t.release_date || null),
        tmdbId: t.id,
      });
    }

    const ranked = [...candidates.values()].sort((a, b) => b.rank - a.rank).slice(0, 6);
    const fuzzy = ranked.length > 0 && ranked.every((c) => c.text < 0.9);
    return { hits: ranked.map((c) => c.hit), fuzzy };
  } catch {
    return { hits: [], fuzzy: false };
  }
}

// ── Studios ─────────────────────────────────────────────────────────────────

async function findStudios(q: string): Promise<SearchStudioHit[]> {
  if (!canUseIndex() || coreWords(q).length < 2) return [];
  try {
    const index = await movieIndex();
    const names = [...new Set(index.map((m) => m.studio).filter((s): s is string => !!s))];
    const matched = names
      .map((n) => ({ n, s: fuzzyScore(q, n) }))
      .filter((x) => x.s >= 0.74)
      .sort((a, b) => b.s - a.s)
      .slice(0, 2)
      .map((x) => x.n);
    const now = today();
    return matched
      .map((name) => ({
        name,
        upcoming: index
          .filter((m) => m.studio === name && (m.release_date ?? "") >= now)
          .sort((a, b) => (a.release_date ?? "").localeCompare(b.release_date ?? ""))
          .slice(0, 6)
          .map(ourMovieHit),
      }))
      .filter((s) => s.upcoming.length > 0);
  } catch {
    return [];
  }
}

// ── People ──────────────────────────────────────────────────────────────────

async function findPeople(q: string): Promise<{ hits: SearchPersonHit[]; fuzzy: boolean }> {
  if (USE_MOCK_SUPPORTING_DATA) return { hits: [], fuzzy: false };
  try {
    let people: PersonIndexRow[] = [];
    let fuzzy = false;
    if (canUseIndex()) {
      const { data: exact } = await createAdminClient()
        .from("people")
        .select("id, tmdb_id, name, profile_url, popularity")
        .ilike("name", `%${q.trim()}%`)
        .order("popularity", { ascending: false })
        .limit(4);
      people = (exact ?? []).map((p) => ({ ...p, popularity: Number(p.popularity ?? 0) }));
      if (people.length < 4) {
        const seen = new Set(people.map((p) => p.id));
        const close = rankWithPopularity(fuzzyRank(await peopleIndex(), q, (p) => [p.name], 0.5)).filter((p) => !seen.has(p.id));
        fuzzy = people.length === 0 && close.length > 0;
        people = [...people, ...close].slice(0, 4);
      }
    }

    const hits: SearchPersonHit[] = people.length ? await withCredits(people) : [];

    // Not in our catalog (e.g. a supporting actor)? TMDB knows everyone.
    if (hits.length < 2 && canUseTmdb()) {
      const have = new Set(people.map((p) => p.tmdb_id));
      const tmdb = (await tmdbSearchPeople(q).catch(() => []))
        .filter((p) => !have.has(p.id) && (p.known_for_department === "Acting" || p.known_for_department === "Directing"))
        .sort((a, b) => b.popularity - a.popularity)
        .slice(0, 4 - hits.length);
      for (const p of tmdb) {
        const role: "actor" | "director" = p.known_for_department === "Directing" ? "director" : "actor";
        hits.push({
          id: `tmdb-${p.id}`,
          name: p.name,
          profile_url: p.profile_path ? tmdbProfileUrl(p.profile_path) : null,
          href: `/talent/${p.id}`,
          credits: (p.known_for ?? [])
            .filter((k) => k.media_type === "movie" && k.title)
            .slice(0, 3)
            .map((k) => ({ href: `/film/${k.id}`, title: k.title!, role, date: k.release_date ?? null })),
        });
      }
    }
    return { hits, fuzzy };
  } catch {
    return { hits: [], fuzzy: false };
  }
}

async function withCredits(people: PersonIndexRow[]): Promise<SearchPersonHit[]> {
  const admin = createAdminClient();
  const { data: credits } = await admin
    .from("movie_credits")
    .select("person_id, movie_id, role")
    .in("person_id", people.map((p) => p.id));
  const movieIds = [...new Set((credits ?? []).map((c) => c.movie_id))];
  const { data: movies } = movieIds.length
    ? await admin.from("movies").select("id, title, release_date, popularity").in("id", movieIds)
    : { data: [] as { id: string; title: string; release_date: string | null; popularity: number | null }[] };
  const byId = new Map((movies ?? []).map((m) => [m.id, m]));
  const now = today();

  return people.map((p) => {
    const mine = (credits ?? []).filter((c) => c.person_id === p.id && byId.has(c.movie_id));
    // Upcoming first (soonest), then the rest by popularity.
    mine.sort((a, b) => {
      const ma = byId.get(a.movie_id)!;
      const mb = byId.get(b.movie_id)!;
      const ua = (ma.release_date ?? "") >= now;
      const ub = (mb.release_date ?? "") >= now;
      if (ua !== ub) return ua ? -1 : 1;
      if (ua) return (ma.release_date ?? "").localeCompare(mb.release_date ?? "");
      return Number(mb.popularity ?? 0) - Number(ma.popularity ?? 0);
    });
    return {
      id: p.id,
      name: p.name,
      profile_url: p.profile_url,
      href: `/talent/${p.id}`,
      credits: mine.slice(0, 3).map((c) => {
        const m = byId.get(c.movie_id)!;
        return { href: `/movies/${m.id}`, title: m.title, role: c.role as "actor" | "director", date: m.release_date ?? null };
      }),
    };
  });
}
