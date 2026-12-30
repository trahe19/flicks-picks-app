import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { USE_MOCK_SUPPORTING_DATA } from "@/lib/flags";
import { scoreMovie } from "@/services/scoring.service";
import { withStats } from "@/services/movie.service";
import type { Movie, MovieStats, MovieWithStats } from "@/types";
import { talentShare, roleLabel, type TalentRole } from "@/utils/talent";
import { currentSeasonYear, seasonWindow } from "@/utils/season";
import { getPersonDetails, getPersonMovieCredits, tmdbPosterUrl, tmdbProfileUrl, type TmdbPersonMovieCredit } from "@/lib/tmdb/client";

/**
 * Actor & director pages. The index is every actor and director with a scoring credit
 * on this season's English-language US releases (actors billed #1 or #2, or the
 * director), ranked by fantasy points, then TMDB popularity. Fantasy points use the same rules as the game:
 * the movie's points × the talent share (lead 50%, co-lead 30%, director 50%).
 * Read-only public data; uses the service-role client so results can be cached.
 */


export interface TalentCard {
  id: string;
  name: string;
  profile_url: string | null;
  role: TalentRole;
  rank: number;
  seasonMovies: number;
  /** Fantasy points this season (released movies only). */
  points: number;
}

export interface TalentCreditRow {
  movieId: string;
  title: string;
  posterUrl: string | null;
  releaseDate: string | null;
  role: TalentRole;
  roleLabel: string;
  share: number;
  moviePoints: number | null; // null = not released / no stats yet
  talentPoints: number | null;
  inSeason: boolean;
  /** Out in theaters (may still have no stats yet). */
  released: boolean;
}

export interface FilmographyItem {
  tmdbId: number;
  title: string;
  year: string | null;
  posterUrl: string | null;
  rating: number; // TMDB audience score out of 10
  votes: number;
  /** Our movie page, when the movie is in our catalog. */
  href: string | null;
  role: string | null;
}

export interface TalentProfile {
  /** Our people.id when the person is in our catalog, else null (TMDB-only page). */
  personId: string | null;
  tmdbId: number | null;
  biography: string | null;
  born: string | null;
  died: string | null;
  birthplace: string | null;
  movieCount: number;
  knownFor: FilmographyItem[];
  highestRated: FilmographyItem[];
  /** Future movies from TMDB, soonest first (including ones not in a draft pool yet). */
  upcoming: FilmographyItem[];
  id: string;
  name: string;
  profile_url: string | null;
  primaryRole: TalentRole;
  rank: number | null;
  seasonYear: number;
  credits: TalentCreditRow[];
  seasonPoints: number;
  releasedThisSeason: number;
  upcomingThisSeason: number;
  bestCredit: TalentCreditRow | null;
  fanScore: { avg: number; count: number } | null;
}

const canQuery = () => !USE_MOCK_SUPPORTING_DATA && !!process.env.SUPABASE_SERVICE_ROLE_KEY;

type CreditJoin = { person_id: string; role: TalentRole; billing: number; movie_id: string };

const talentIndex = unstable_cache(
  async (year: number | null): Promise<{ actors: TalentCard[]; directors: TalentCard[] }> => {
    const admin = createAdminClient();
    // A calendar year for the rankings, or this season's window for the draft index.
    const { from, to } = year ? { from: `${year}-01-01`, to: `${year}-12-31` } : seasonWindow(currentSeasonYear());
    // Scoring credits on this season's English-language movies with a US release (no Bollywood, K-film, etc.).
    const scoring: CreditJoin[] = [];
    for (let page = 0; page < 10; page++) {
      const { data } = await admin
        .from("movie_credits")
        .select("person_id, role, billing, movie_id, movies!inner(original_language, release_date, us_release)")
        .eq("movies.original_language", "en")
        .gte("movies.release_date", from)
        .lte("movies.release_date", to)
        .or("us_release.is.null,us_release.neq.none", { referencedTable: "movies" })
        .or("role.eq.director,billing.lte.1")
        .range(page * 1000, page * 1000 + 999);
      const rows = (data ?? []) as unknown as CreditJoin[];
      scoring.push(...rows.filter((c) => c.role === "director" || c.billing <= 1));
      if (rows.length < 1000) break;
    }
    const ids = [...new Set(scoring.map((c) => c.person_id))];
    if (!ids.length) return { actors: [], directors: [] };

    const people: { id: string; name: string; profile_url: string | null; popularity: number }[] = [];
    for (let i = 0; i < ids.length; i += 500) {
      const { data } = await admin.from("people").select("id, name, profile_url, popularity").in("id", ids.slice(i, i + 500));
      people.push(...(data ?? []).map((p) => ({ ...p, popularity: Number(p.popularity ?? 0) })));
    }
    const inSeason = new Set(scoring.map((c) => c.movie_id));

    // Each released movie's FlicksPoints, exactly as the game scores it (movies.fantasy_points).
    const today = new Date().toISOString().slice(0, 10);
    const moviePts = new Map<string, number>();
    const movieIds = [...inSeason];
    for (let i = 0; i < movieIds.length; i += 300) {
      const { data } = await admin.from("movies").select("id, fantasy_points").in("id", movieIds.slice(i, i + 300)).lte("release_date", today).not("fantasy_points", "is", null);
      for (const row of data ?? []) moviePts.set(row.id, Number(row.fantasy_points));
    }

    const build = (role: TalentRole): TalentCard[] => {
      const mine = new Map<string, number>();
      const pts = new Map<string, number>();
      for (const c of scoring) {
        if (c.role !== role) continue;
        mine.set(c.person_id, (mine.get(c.person_id) ?? 0) + 1);
        const mp = moviePts.get(c.movie_id);
        if (mp !== undefined) pts.set(c.person_id, (pts.get(c.person_id) ?? 0) + mp * talentShare(role, c.billing));
      }
      // Ranked by fantasy points this season; people whose movies haven't opened yet follow by buzz (TMDB popularity).
      return people
        .filter((p) => mine.has(p.id))
        .sort((a, b) => (pts.get(b.id) ?? 0) - (pts.get(a.id) ?? 0) || b.popularity - a.popularity)
        .map((p, i) => ({
          id: p.id,
          name: p.name,
          profile_url: p.profile_url,
          role,
          rank: i + 1,
          seasonMovies: mine.get(p.id) ?? 0,
          points: Math.round((pts.get(p.id) ?? 0) * 10) / 10,
        }));
    };
    return { actors: build("actor"), directors: build("director") };
  },
  ["talent-index-v2"],
  { revalidate: 3600 },
);

/** Talent ranked by FlicksPoints: this season (no year) or a calendar year. */
export async function getTalentIndex(year?: number): Promise<{ actors: TalentCard[]; directors: TalentCard[] }> {
  if (!canQuery()) return { actors: [], directors: [] };
  try {
    return await talentIndex(year ?? null);
  } catch {
    return { actors: [], directors: [] };
  }
}

/** Accepts our people.id (uuid) or a TMDB person id (digits), so cast lists can link to anyone. */
export async function getTalentProfile(idOrTmdb: string): Promise<TalentProfile | null> {
  const isUuid = /^[0-9a-f-]{36}$/.test(idOrTmdb);
  const isTmdb = /^\d{1,10}$/.test(idOrTmdb);
  if (!isUuid && !isTmdb) return null;
  const hasDb = canQuery();
  const hasTmdb = !USE_MOCK_SUPPORTING_DATA && !!process.env.TMDB_TOKEN;
  if (!hasDb && !hasTmdb) return null;

  const admin = hasDb ? createAdminClient() : null;
  let person: { id: string; name: string; profile_url: string | null; tmdb_id: number | null } | null = null;
  if (admin) {
    const q = admin.from("people").select("id, name, profile_url, tmdb_id");
    const { data } = await (isUuid ? q.eq("id", idOrTmdb) : q.eq("tmdb_id", Number(idOrTmdb))).maybeSingle();
    person = data;
  }
  if (isUuid && !person) return null;
  const tmdbId = person?.tmdb_id ?? (isTmdb ? Number(idOrTmdb) : null);

  const [tmdb, filmography] = await Promise.all([
    hasTmdb && tmdbId ? getPersonDetails(tmdbId).catch(() => null) : null,
    hasTmdb && tmdbId ? getPersonMovieCredits(tmdbId).catch(() => null) : null,
  ]);
  if (!person && !tmdb) return null;

  const seasonYear = currentSeasonYear();
  const { from, to } = seasonWindow(seasonYear);
  const [creditsRes, index, fanRes] = await Promise.all([
    admin && person ? admin.from("movie_credits").select("movie_id, role, billing").eq("person_id", person.id) : { data: [] },
    getTalentIndex(),
    admin && person ? admin.from("person_rating_stats").select("role, avg_score, ratings").eq("person_id", person.id) : { data: [] },
  ]);
  const credits = (creditsRes.data ?? []) as { movie_id: string; role: TalentRole; billing: number }[];
  const fan = (fanRes.data ?? []) as { role: string; avg_score: number; ratings: number }[];

  const movieIds = [...new Set(credits.map((c) => c.movie_id))];
  const { data: movies } = admin && movieIds.length
    ? await admin.from("movies").select("*, movie_stats(*)").in("id", movieIds)
    : { data: [] };
  type JoinRow = Movie & { movie_stats?: MovieStats | MovieStats[] | null };
  const byId = new Map<string, MovieWithStats>(((movies ?? []) as unknown as JoinRow[]).map((m) => [m.id, withStats(m)]));

  const today = new Date().toISOString().slice(0, 10);
  const rows: TalentCreditRow[] = credits
    .filter((c) => byId.has(c.movie_id))
    .map((c) => {
      const m = byId.get(c.movie_id)!;
      const share = talentShare(c.role, c.billing);
      const released = !!m.release_date && m.release_date <= today;
      // Same number the game uses (stored per movie); fall back to live stats if it isn't stored yet.
      const stored = (m as Movie & { fantasy_points?: number | null }).fantasy_points;
      const moviePoints = !released ? null : stored != null ? Number(stored) : m.stats ? scoreMovie(m).total_points : null;
      return {
        movieId: m.id,
        title: m.title,
        posterUrl: m.poster_url ?? null,
        releaseDate: m.release_date ?? null,
        role: c.role,
        roleLabel: roleLabel(c.role, c.billing),
        share,
        moviePoints,
        talentPoints: moviePoints === null ? null : Math.round(moviePoints * share * 10) / 10,
        inSeason: !!m.release_date && m.release_date >= from && m.release_date <= to,
        released,
      };
    })
    .sort((a, b) => (b.releaseDate ?? "").localeCompare(a.releaseDate ?? ""));

  const season = rows.filter((r) => r.inSeason && r.share > 0);
  const scored = season.filter((r) => r.talentPoints !== null);
  const directing = rows.filter((r) => r.role === "director").length;
  const primaryRole: TalentRole =
    rows.length > 0 ? (directing > rows.length / 2 ? "director" : "actor") : tmdb?.known_for_department === "Directing" ? "director" : "actor";
  const list = primaryRole === "actor" ? index.actors : index.directors;
  const fanRow = fan.find((f) => f.role === primaryRole) ?? fan[0];

  // Filmography from TMDB: what they're known for (most votes) and their best-rated movies.
  const raw: TmdbPersonMovieCredit[] = filmography
    ? primaryRole === "director"
      ? filmography.crew.filter((c) => c.job === "Director")
      : filmography.cast
    : [];
  const allUnique = [...new Map(raw.map((m) => [m.id, m])).values()];
  const unique = allUnique.filter((m) => m.release_date && m.release_date <= today);
  const future = allUnique
    .filter((m) => !m.release_date || m.release_date > today)
    .sort((a, b) => (a.release_date || "9999").localeCompare(b.release_date || "9999"))
    .slice(0, 10);
  const ourIds = new Map<number, string>();
  if (admin && unique.length) {
    const { data } = await admin.from("movies").select("id, tmdb_id").in("tmdb_id", [...future, ...unique].map((m) => m.id).slice(0, 300));
    for (const r of data ?? []) if (r.tmdb_id) ourIds.set(r.tmdb_id, r.id);
  }
  const toItem = (m: TmdbPersonMovieCredit): FilmographyItem => ({
    tmdbId: m.id,
    title: m.title,
    year: m.release_date ? (m.release_date > today ? new Date(`${m.release_date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : m.release_date.slice(0, 4)) : "TBA",
    posterUrl: m.poster_path ? tmdbPosterUrl(m.poster_path, "w342") : null,
    rating: Math.round(m.vote_average * 10) / 10,
    votes: m.vote_count,
    href: ourIds.has(m.id) ? `/movies/${ourIds.get(m.id)}` : `/film/${m.id}`,
    role: m.character || m.job || null,
  });
  const knownFor = [...unique].sort((a, b) => b.vote_count - a.vote_count).slice(0, 10).map(toItem);
  const highestRated = unique
    .filter((m) => m.vote_count >= 300)
    .sort((a, b) => b.vote_average - a.vote_average)
    .slice(0, 10)
    .map(toItem);

  const name = person?.name ?? tmdb!.name;
  const photo = tmdb?.profile_path ? tmdbProfileUrl(tmdb.profile_path, "h632") : person?.profile_url ?? null;

  return {
    id: person?.id ?? String(tmdbId),
    personId: person?.id ?? null,
    tmdbId,
    name,
    profile_url: photo,
    biography: tmdb?.biography?.trim() || null,
    born: tmdb?.birthday ?? null,
    died: tmdb?.deathday ?? null,
    birthplace: tmdb?.place_of_birth ?? null,
    movieCount: unique.length,
    knownFor,
    highestRated,
    upcoming: future.map(toItem),
    primaryRole,
    rank: person ? (list.find((t) => t.id === person!.id)?.rank ?? null) : null,
    seasonYear,
    credits: rows,
    seasonPoints: Math.round(scored.reduce((s, r) => s + (r.talentPoints ?? 0), 0) * 10) / 10,
    releasedThisSeason: season.filter((r) => r.released).length,
    upcomingThisSeason: season.filter((r) => !r.released).length,
    bestCredit: [...rows].filter((r) => r.talentPoints !== null).sort((a, b) => (b.talentPoints ?? 0) - (a.talentPoints ?? 0))[0] ?? null,
    fanScore: fanRow ? { avg: Number(fanRow.avg_score), count: fanRow.ratings } : null,
  };
}
