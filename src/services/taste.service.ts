/**
 * Taste profile + "movies you've probably seen". SERVER-ONLY (service role).
 *
 * The taste profile is built from everything someone has told us, strongest first:
 * Top Four > ratings (above/below their own average) > watched > watchlist > followed
 * actors/directors > what their friends watched. Every tap makes it sharper.
 *
 * "Probably seen" ≠ "recommended": it ranks movies by how likely you've already watched
 * them (popular *for their decade*, so classics compete with this year's hits), tilted
 * toward your genres, eras, favorite people and what your friends have seen.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";

const db = () => createAdminClient() as unknown as SupabaseClient;

type CatalogMovie = { id: string; title: string; release_year: number | null; poster_url: string | null; genres: string[] | null; popularity: number | null };

export interface TasteProfile {
  /** How much each genre pulls (roughly -1..1). */
  genres: Map<string, number>;
  /** Actors/directors they like (our people ids). */
  people: Map<string, number>;
  /** Share of their movies per decade (1990, 2000…). */
  decades: Map<number, number>;
  /** Movie ids they've rated, watched or put in their Top Four. */
  seen: Set<string>;
  /** How many friends watched/rated each movie. */
  friends: Map<string, number>;
  /** Their favorites, for "because you liked…" */
  liked: { id: string; title: string }[];
  signals: number;
}

export interface SeenSuggestion {
  movieId: string;
  title: string;
  year: number | null;
  poster: string | null;
  genres: string[];
  why: string;
}

const decadeOf = (y: number | null) => (y ? Math.floor(y / 10) * 10 : null);

export async function getTasteProfile(userId: string): Promise<TasteProfile> {
  const [ratings, watched, watchlist, top, talent, follows] = await Promise.all([
    db().from("ratings").select("movie_id, score").eq("user_id", userId).eq("role", "movie").limit(3000),
    db().from("watched").select("movie_id").eq("user_id", userId).limit(5000),
    db().from("watchlist").select("movie_id").eq("user_id", userId).limit(2000),
    db().from("top_four").select("movie_id").eq("user_id", userId),
    db().from("talent_follows").select("tmdb_person_id").eq("user_id", userId),
    db().from("follows").select("followee_id").eq("follower_id", userId).limit(500),
  ]);

  const rated = ((ratings.data ?? []) as { movie_id: string; score: number }[]).filter((r) => r.movie_id);
  const mean = rated.length ? rated.reduce((n, r) => n + Number(r.score), 0) / rated.length : 7;
  // Weight per movie: how much it says about their taste.
  const weight = new Map<string, number>();
  const bump = (id: string, w: number) => weight.set(id, (weight.get(id) ?? 0) + w);
  for (const r of rated) bump(r.movie_id, (Number(r.score) - mean) / 2.5 + 0.3);
  for (const w of (watched.data ?? []) as { movie_id: string }[]) if (!weight.has(w.movie_id)) bump(w.movie_id, 0.35);
  for (const w of (watchlist.data ?? []) as { movie_id: string }[]) bump(w.movie_id, 0.2);
  const topIds = ((top.data ?? []) as { movie_id: string | null }[]).map((t) => t.movie_id).filter((x): x is string => !!x);
  for (const id of topIds) bump(id, 1.5);

  const seen = new Set<string>([...rated.map((r) => r.movie_id), ...((watched.data ?? []) as { movie_id: string }[]).map((w) => w.movie_id), ...topIds]);
  const ids = [...weight.keys()];

  const [movies, credits, followedPeople] = await Promise.all([
    ids.length ? db().from("movies").select("id, title, release_year, genres").in("id", ids.slice(0, 1000)) : Promise.resolve({ data: [] }),
    ids.length
      ? db().from("movie_credits").select("movie_id, person_id, role, billing").in("movie_id", ids.slice(0, 1000)).or("role.eq.director,billing.lte.3").limit(8000)
      : Promise.resolve({ data: [] }),
    ((talent.data ?? []) as { tmdb_person_id: number }[]).length
      ? db().from("people").select("id").in("tmdb_id", ((talent.data ?? []) as { tmdb_person_id: number }[]).map((t) => t.tmdb_person_id))
      : Promise.resolve({ data: [] }),
  ]);

  const genres = new Map<string, number>();
  const decades = new Map<number, number>();
  const byId = new Map<string, { title: string; release_year: number | null; genres: string[] | null }>();
  for (const m of (movies.data ?? []) as { id: string; title: string; release_year: number | null; genres: string[] | null }[]) {
    byId.set(m.id, m);
    const w = weight.get(m.id) ?? 0;
    for (const g of m.genres ?? []) genres.set(g, (genres.get(g) ?? 0) + w);
    const d = decadeOf(m.release_year);
    if (d && seen.has(m.id)) decades.set(d, (decades.get(d) ?? 0) + 1);
  }
  const maxG = Math.max(1, ...[...genres.values()].map(Math.abs));
  for (const [g, v] of genres) genres.set(g, v / maxG);
  const totalD = [...decades.values()].reduce((n, v) => n + v, 0);
  for (const [d, v] of decades) decades.set(d, v / Math.max(1, totalD));

  const people = new Map<string, number>();
  for (const c of (credits.data ?? []) as { movie_id: string; person_id: string }[]) {
    const w = weight.get(c.movie_id) ?? 0;
    if (w > 0) people.set(c.person_id, (people.get(c.person_id) ?? 0) + w);
  }
  for (const p of (followedPeople.data ?? []) as { id: string }[]) people.set(p.id, (people.get(p.id) ?? 0) + 2);

  // Friends: what the people you follow watched or rated (light signal, capped).
  const friendIds = ((follows.data ?? []) as { followee_id: string }[]).map((f) => f.followee_id).slice(0, 200);
  const friends = new Map<string, number>();
  if (friendIds.length) {
    const [fr, fw] = await Promise.all([
      db().from("ratings").select("movie_id").in("user_id", friendIds).eq("role", "movie").limit(5000),
      db().from("watched").select("movie_id").in("user_id", friendIds).limit(5000),
    ]);
    for (const r of [...((fr.data ?? []) as { movie_id: string }[]), ...((fw.data ?? []) as { movie_id: string }[])]) friends.set(r.movie_id, (friends.get(r.movie_id) ?? 0) + 1);
  }

  const liked = [...weight.entries()]
    .filter(([id, w]) => w >= 0.6 && byId.has(id))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([id]) => ({ id, title: byId.get(id)!.title }));

  return { genres, people, decades, seen, friends, liked, signals: weight.size + people.size };
}

// The candidate pool (popular English movies with posters, by decade) is the same for
// everyone, so keep it in memory for an hour.
let poolCache: { at: number; movies: (CatalogMovie & { seenOdds: number })[] } | null = null;

async function candidatePool() {
  if (poolCache && Date.now() - poolCache.at < 3_600_000) return poolCache.movies;
  const decades = [2020, 2010, 2000, 1990, 1980, 1970, 1960, 1950];
  const perDecade = await Promise.all(
    decades.map((d) =>
      db()
        .from("movies")
        .select("id, title, release_year, poster_url, genres, popularity")
        .eq("original_language", "en")
        .not("poster_url", "is", null)
        .gte("release_year", d)
        .lte("release_year", d === 2020 ? new Date().getFullYear() : d + 9)
        .lte("release_date", new Date().toISOString().slice(0, 10))
        .order("popularity", { ascending: false })
        .limit(d >= 1990 ? 400 : 150),
    ),
  );
  const movies: (CatalogMovie & { seenOdds: number })[] = [];
  perDecade.forEach((res, i) => {
    const rows = (res.data ?? []) as CatalogMovie[];
    // Rank within the decade: the 1st most popular 1980s movie is as "seen" as the 1st 2010s one.
    // Older decades get a small discount (fewer people have caught up on them).
    const age = i * 0.06;
    rows.forEach((m, rank) => movies.push({ ...m, seenOdds: Math.max(0, 1 - rank / rows.length - age) }));
  });
  poolCache = { at: Date.now(), movies };
  return movies;
}

/**
 * Movies this person has most likely already watched, best guesses first.
 * `exclude` = ids they skipped this session ("not seen"), so the next batch is fresh.
 */
export async function getSeenSuggestions(userId: string, exclude: string[] = [], limit = 24): Promise<SeenSuggestion[]> {
  const [taste, pool] = await Promise.all([getTasteProfile(userId), candidatePool()]);
  const skip = new Set([...taste.seen, ...exclude]);

  // Movies featuring people they like, even if they're outside the popular pool.
  const topPeople = [...taste.people.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([id]) => id);
  const personMovies = new Map<string, number>();
  if (topPeople.length) {
    const { data } = await db().from("movie_credits").select("movie_id, person_id").in("person_id", topPeople).limit(3000);
    for (const c of (data ?? []) as { movie_id: string; person_id: string }[]) {
      personMovies.set(c.movie_id, (personMovies.get(c.movie_id) ?? 0) + (taste.people.get(c.person_id) ?? 0));
    }
  }
  const maxP = Math.max(1, ...personMovies.values());
  const cold = taste.signals < 3;

  const scored = pool
    .filter((m) => !skip.has(m.id))
    .map((m) => {
      const g = m.genres?.length ? m.genres.reduce((n, x) => n + (taste.genres.get(x) ?? 0), 0) / m.genres.length : 0;
      const d = decadeOf(m.release_year);
      const era = d ? (taste.decades.get(d) ?? 0) : 0;
      const person = (personMovies.get(m.id) ?? 0) / maxP;
      const friends = Math.min(1, (taste.friends.get(m.id) ?? 0) / 3);
      // Cold start leans on "everyone's seen it"; with signals, taste matters more.
      const score = cold ? m.seenOdds : 0.45 * m.seenOdds + 0.2 * g + 0.15 * era + 0.1 * person + 0.1 * friends;
      const why =
        friends >= 0.34 ? `${taste.friends.get(m.id)} friend${(taste.friends.get(m.id) ?? 0) > 1 ? "s" : ""} saw it` : person > 0.3 ? "Has people you like" : g > 0.3 ? `You like ${m.genres?.[0] ?? "this genre"}` : `A ${d ?? ""}s favorite`.trim();
      return { m, score, why };
    })
    .sort((a, b) => b.score - a.score);

  // Keep it varied: no more than 4 from one decade in a batch.
  const perDecade = new Map<number, number>();
  const out: SeenSuggestion[] = [];
  for (const { m, why } of scored) {
    const d = decadeOf(m.release_year) ?? 0;
    if ((perDecade.get(d) ?? 0) >= Math.ceil(limit / 4)) continue;
    perDecade.set(d, (perDecade.get(d) ?? 0) + 1);
    out.push({ movieId: m.id, title: m.title, year: m.release_year, poster: m.poster_url, genres: (m.genres ?? []).slice(0, 2), why });
    if (out.length >= limit) break;
  }
  return out;
}
