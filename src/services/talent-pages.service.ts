import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { USE_MOCK_SUPPORTING_DATA } from "@/lib/flags";
import { scoreMovie } from "@/services/scoring.service";
import { withStats } from "@/services/movie.service";
import type { Movie, MovieStats, MovieWithStats } from "@/types";
import { talentShare, roleLabel, type TalentRole } from "@/utils/talent";
import { currentSeasonYear, seasonWindow } from "@/utils/season";

/**
 * Actor & director pages. The index is the top 200 actors and top 50 directors
 * (by TMDB popularity) who have a scoring credit in our catalog: actors billed
 * #1 or #2, or the director. Fantasy points use the same rules as the game:
 * the movie's points × the talent share (lead 50%, co-lead 30%, director 50%).
 * Read-only public data; uses the service-role client so results can be cached.
 */

export const TOP_ACTORS = 200;
export const TOP_DIRECTORS = 50;

export interface TalentCard {
  id: string;
  name: string;
  profile_url: string | null;
  role: TalentRole;
  rank: number;
  seasonMovies: number;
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
}

export interface TalentProfile {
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
  async (): Promise<{ actors: TalentCard[]; directors: TalentCard[] }> => {
    const admin = createAdminClient();
    const { from, to } = seasonWindow(currentSeasonYear());
    const { data: credits } = await admin.from("movie_credits").select("person_id, role, billing, movie_id");
    const scoring = ((credits ?? []) as CreditJoin[]).filter((c) => c.role === "director" || c.billing <= 1);
    const ids = [...new Set(scoring.map((c) => c.person_id))];
    if (!ids.length) return { actors: [], directors: [] };

    const people: { id: string; name: string; profile_url: string | null; popularity: number }[] = [];
    for (let i = 0; i < ids.length; i += 500) {
      const { data } = await admin.from("people").select("id, name, profile_url, popularity").in("id", ids.slice(i, i + 500));
      people.push(...(data ?? []).map((p) => ({ ...p, popularity: Number(p.popularity ?? 0) })));
    }
    const { data: seasonMovies } = await admin.from("movies").select("id").gte("release_date", from).lte("release_date", to);
    const inSeason = new Set((seasonMovies ?? []).map((m) => m.id));

    const build = (role: TalentRole, limit: number): TalentCard[] => {
      const mine = new Map<string, number>();
      for (const c of scoring) if (c.role === role) mine.set(c.person_id, (mine.get(c.person_id) ?? 0) + (inSeason.has(c.movie_id) ? 1 : 0));
      return people
        .filter((p) => mine.has(p.id))
        .sort((a, b) => b.popularity - a.popularity)
        .slice(0, limit)
        .map((p, i) => ({ id: p.id, name: p.name, profile_url: p.profile_url, role, rank: i + 1, seasonMovies: mine.get(p.id) ?? 0 }));
    };
    return { actors: build("actor", TOP_ACTORS), directors: build("director", TOP_DIRECTORS) };
  },
  ["talent-index"],
  { revalidate: 3600 },
);

export async function getTalentIndex(): Promise<{ actors: TalentCard[]; directors: TalentCard[] }> {
  if (!canQuery()) return { actors: [], directors: [] };
  try {
    return await talentIndex();
  } catch {
    return { actors: [], directors: [] };
  }
}

export async function getTalentProfile(personId: string): Promise<TalentProfile | null> {
  if (!canQuery() || !/^[0-9a-f-]{36}$/.test(personId)) return null;
  const admin = createAdminClient();
  const { data: person } = await admin.from("people").select("id, name, profile_url").eq("id", personId).maybeSingle();
  if (!person) return null;

  const seasonYear = currentSeasonYear();
  const { from, to } = seasonWindow(seasonYear);
  const [{ data: credits }, index, { data: fan }] = await Promise.all([
    admin.from("movie_credits").select("movie_id, role, billing").eq("person_id", personId),
    getTalentIndex(),
    admin.from("person_rating_stats").select("role, avg_score, ratings").eq("person_id", personId),
  ]);
  const movieIds = [...new Set((credits ?? []).map((c) => c.movie_id))];
  const { data: movies } = movieIds.length
    ? await admin.from("movies").select("*, movie_stats(*)").in("id", movieIds)
    : { data: [] };
  type JoinRow = Movie & { movie_stats?: MovieStats | MovieStats[] | null };
  const byId = new Map<string, MovieWithStats>(((movies ?? []) as unknown as JoinRow[]).map((m) => [m.id, withStats(m)]));

  const today = new Date().toISOString().slice(0, 10);
  const rows: TalentCreditRow[] = ((credits ?? []) as { movie_id: string; role: TalentRole; billing: number }[])
    .filter((c) => byId.has(c.movie_id))
    .map((c) => {
      const m = byId.get(c.movie_id)!;
      const share = talentShare(c.role, c.billing);
      const released = !!m.release_date && m.release_date <= today;
      const moviePoints = released && m.stats ? scoreMovie(m).total_points : null;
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
      };
    })
    .sort((a, b) => (b.releaseDate ?? "").localeCompare(a.releaseDate ?? ""));

  const season = rows.filter((r) => r.inSeason && r.share > 0);
  const scored = season.filter((r) => r.talentPoints !== null);
  const directing = rows.filter((r) => r.role === "director").length;
  const primaryRole: TalentRole = directing > rows.length / 2 ? "director" : "actor";
  const list = primaryRole === "actor" ? index.actors : index.directors;
  const fanRow = (fan ?? []).find((f) => f.role === primaryRole) ?? (fan ?? [])[0];

  return {
    id: person.id,
    name: person.name,
    profile_url: person.profile_url,
    primaryRole,
    rank: list.find((t) => t.id === person.id)?.rank ?? null,
    seasonYear,
    credits: rows,
    seasonPoints: Math.round(scored.reduce((s, r) => s + (r.talentPoints ?? 0), 0) * 10) / 10,
    releasedThisSeason: scored.length,
    upcomingThisSeason: season.length - scored.length,
    bestCredit: [...rows].filter((r) => r.talentPoints !== null).sort((a, b) => (b.talentPoints ?? 0) - (a.talentPoints ?? 0))[0] ?? null,
    fanScore: fanRow ? { avg: Number(fanRow.avg_score), count: fanRow.ratings } : null,
  };
}
