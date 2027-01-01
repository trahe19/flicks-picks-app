import { POOL_MIN_POPULARITY, POOL_FILTER } from "@/services/movie.service";
/**
 * Draftable actors and directors, shaped like movies so the draft room can list,
 * queue and pick them with the same components. SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { draftPoolStart, seasonWindow } from "@/utils/season";
import { SCORING_BILLING_MAX, talentKey, roleLabel, type TalentRole } from "@/utils/talent";
import type { MovieWithStats } from "@/types";

export interface TalentMovie {
  movie_id: string;
  title: string;
  release_date: string | null;
  billing: number;
}

/** Synthetic "movie" for a talent pick. id = "actor:<uuid>" / "director:<uuid>". */
export type TalentDraftable = MovieWithStats & {
  talent: { role: TalentRole; person_id: string; name: string; movies: TalentMovie[] };
};

type CreditRow = {
  person_id: string;
  role: TalentRole;
  billing: number;
  people: { id: string; name: string; profile_url: string | null; popularity: number } | null;
  movies: { id: string; title: string; release_date: string | null; popularity: number } | null;
};

export function toDraftable(
  role: TalentRole,
  person: { id: string; name: string; profile_url: string | null; popularity: number },
  movies: TalentMovie[]
): TalentDraftable {
  const sorted = [...movies].sort((a, b) => (a.release_date ?? "9").localeCompare(b.release_date ?? "9"));
  const first = sorted[0]?.release_date ?? null;
  const now = new Date().toISOString();
  return {
    id: talentKey(role, person.id),
    title: person.name,
    release_year: first ? Number(first.slice(0, 4)) : null,
    release_date: first,
    tmdb_id: null,
    imdb_id: null,
    poster_url: person.profile_url,
    backdrop_url: null,
    trailer_url: null,
    overview: sorted.map((m) => `${m.title} (${roleLabel(role, m.billing)})`).join(" · "),
    genres: [role === "actor" ? "Actor" : "Director"],
    runtime_minutes: null,
    popularity: Number(person.popularity ?? 0),
    studio: sorted.map((m) => m.title).join(", "),
    created_at: now,
    updated_at: now,
    stats: null,
    talent: { role, person_id: person.id, name: person.name, movies: sorted },
  };
}

/**
 * Everyone with a scoring credit (top-2 billed actor, or director) on a movie in
 * this draft's pool window, most popular first.
 */
export async function getTalentPool(seasonYear: number, now: Date = new Date()): Promise<TalentDraftable[]> {
  const admin = createAdminClient();
  const from = draftPoolStart(seasonYear, now);
  const { to } = seasonWindow(seasonYear);
  // Two simple lookups instead of one big join: the pool's movies first, then their credits. (Joining
  // the whole credits table against a date range grew slow enough to time out and come back empty.)
  const { data: movieRows, error: mErr } = await admin
    .from("movies")
    .select("id, title, release_date, popularity")
    .gte("release_date", from)
    .lte("release_date", to)
    .or(POOL_FILTER)
    .gte("popularity", POOL_MIN_POPULARITY)
    .limit(2000);
  if (mErr) throw new Error(`Couldn't load the season's movies: ${mErr.message}`);
  const movieById = new Map((movieRows ?? []).map((m) => [m.id as string, m as NonNullable<CreditRow["movies"]>]));
  const ids = [...movieById.keys()];
  const rows: CreditRow[] = [];
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await admin
      .from("movie_credits")
      .select("person_id, role, billing, movie_id, people(id, name, profile_url, popularity)")
      .in("movie_id", ids.slice(i, i + 150))
      .lte("billing", SCORING_BILLING_MAX);
    if (error) throw new Error(`Couldn't load actors and directors: ${error.message}`);
    for (const r of (data ?? []) as unknown as Array<Omit<CreditRow, "movies"> & { movie_id: string }>) {
      rows.push({ ...r, movies: movieById.get(r.movie_id) ?? null });
    }
  }
  const groups = new Map<string, { role: TalentRole; person: NonNullable<CreditRow["people"]>; movies: TalentMovie[] }>();
  for (const r of rows) {
    if (!r.people || !r.movies) continue;
    const key = talentKey(r.role, r.person_id);
    const g = groups.get(key) ?? { role: r.role, person: r.people, movies: [] };
    g.movies.push({ movie_id: r.movies.id, title: r.movies.title, release_date: r.movies.release_date, billing: r.billing });
    groups.set(key, g);
  }
  return [...groups.values()]
    .map((g) => toDraftable(g.role, g.person, g.movies))
    .sort((a, b) => b.popularity - a.popularity);
}

/** Is this person a valid talent pick for the draft right now? */
export async function isTalentInPool(seasonYear: number, role: TalentRole, personId: string, now: Date = new Date()): Promise<boolean> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("movie_credits")
    .select("movie_id, billing, movies!inner(release_date)")
    .eq("person_id", personId)
    .eq("role", role)
    .lte("billing", SCORING_BILLING_MAX)
    .gte("movies.release_date", draftPoolStart(seasonYear, now))
    .eq("movies.original_language", "en")
    .or("us_release.is.null,us_release.neq.none", { referencedTable: "movies" })
    .lte("movies.release_date", seasonWindow(seasonYear).to)
    .limit(1);
  return !!data?.length;
}
