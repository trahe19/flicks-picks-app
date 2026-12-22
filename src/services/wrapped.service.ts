/**
 * FlicksPicks Wrapped: your year in ratings, out in early December (like Spotify).
 * Wrapped {year} covers ratings made Dec 1 of the year before through Nov 30, so
 * December ratings roll into next year's. Ratings with "Watched this year" unticked
 * (movies seen before) are left out. SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { getUserRatings, getMovieScores, type UserRating } from "@/services/ratings.service";
import { getSeasonStandings } from "@/services/matchup.service";

export const WRAPPED_DAY = 3; // December 3

export function wrappedWindow(year: number): { from: string; to: string } {
  return { from: `${year - 1}-12-01T00:00:00Z`, to: `${year}-12-01T00:00:00Z` };
}

export function wrappedReleaseDate(year: number): string {
  return `${year}-12-${String(WRAPPED_DAY).padStart(2, "0")}`;
}

/** The newest Wrapped that's out (this year's from Dec 3, otherwise last year's). */
export function latestWrappedYear(now: Date = new Date()): number {
  const y = now.getUTCFullYear();
  return now.toISOString().slice(0, 10) >= wrappedReleaseDate(y) ? y : y - 1;
}

export function isWrappedOut(year: number, now: Date = new Date()): boolean {
  return now.toISOString().slice(0, 10) >= wrappedReleaseDate(year);
}

/** Did this person rate any movie in that Wrapped's window? (No ratings, no Wrapped banner.) */
export async function hasWrappedRatings(userId: string, year: number): Promise<boolean> {
  const { from, to } = wrappedWindow(year);
  const { count } = await createAdminClient()
    .from("ratings")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("role", "movie")
    .eq("watched_earlier", false)
    .gte("created_at", from)
    .lt("created_at", to);
  return (count ?? 0) > 0;
}

export interface WrappedPick {
  id: string;
  title: string;
  image: string | null;
  score: number;
  detail: string | null;
}

export interface Wrapped {
  year: number;
  user: { id: string; name: string; avatar_url: string | null };
  preview: boolean; // admin "so far" view
  movieCount: number;
  hours: number;
  avgScore: number | null;
  siteAvg: number | null;
  personality: { title: string; line: string };
  topMovies: WrappedPick[];
  topActors: WrappedPick[];
  topDirectors: WrappedPick[];
  topGenre: { name: string; count: number } | null;
  hotTake: { title: string; image: string | null; yours: number; site: number } | null;
  perfectTens: number;
  bestMonth: { label: string; count: number } | null;
  league: { guild: string; rank: number; of: number; record: string } | null;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function personality(avg: number | null, siteAvg: number | null, count: number): { title: string; line: string } {
  if (!count) return { title: "The Newcomer", line: "Your story is just getting started." };
  if (avg == null) return { title: "The Critic", line: "" };
  const diff = siteAvg == null ? 0 : avg - siteAvg;
  if (count >= 100) return { title: "The Marathoner", line: `${count} ratings. Do you ever leave the theater?` };
  if (diff <= -1) return { title: "The Tough Critic", line: `You rate ${Math.abs(diff).toFixed(1)} points below the crowd. Hard to impress.` };
  if (diff >= 1) return { title: "The Optimist", line: `You rate ${diff.toFixed(1)} points above the crowd. You find the good in everything.` };
  if (avg >= 8) return { title: "The Superfan", line: "You know what you like, and you like a lot." };
  return { title: "The Tastemaker", line: "Right in step with the crowd, with a few surprises." };
}

function topBy(list: UserRating[], n: number, pick: (r: UserRating) => WrappedPick): WrappedPick[] {
  return [...list]
    .sort((a, b) => b.score - a.score || a.created_at.localeCompare(b.created_at))
    .slice(0, n)
    .map(pick);
}

/** Your best fantasy finish this season among real (non-simulation) guilds. */
async function bestLeague(userId: string, season: number): Promise<Wrapped["league"]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("guild_critics")
    .select("guild_id, guilds!inner(name, season_year, is_simulation)")
    .eq("critic_id", userId)
    .eq("guilds.season_year", season)
    .eq("guilds.is_simulation", false);
  type G = { guild_id: string; guilds: { name: string } };
  let best: Wrapped["league"] = null;
  for (const g of (data ?? []) as unknown as G[]) {
    const s = await getSeasonStandings(g.guild_id, season);
    const i = s.standings.findIndex((r) => r.critic_id === userId);
    if (i < 0 || s.standings.length < 2) continue;
    const r = s.standings[i];
    const cand = { guild: g.guilds.name, rank: i + 1, of: s.standings.length, record: `${r.wins}–${r.losses}` };
    if (!best || cand.rank / cand.of < best.rank / best.of) best = cand;
  }
  return best;
}

export async function buildWrapped(userId: string, year: number, opts: { preview?: boolean } = {}): Promise<Wrapped | null> {
  const admin = createAdminClient();
  const { data: profile } = await admin.from("profiles").select("id, display_name, avatar_url, is_bot").eq("id", userId).maybeSingle();
  if (!profile || profile.is_bot) return null;

  // Preview (admins, before release day): everything so far this year.
  const win = wrappedWindow(year);
  const all = await getUserRatings(userId, opts.preview ? { from: win.from } : win);
  // Movies you marked as seen before this year (catch-up ratings) stay out, cast and director included.
  const earlier = new Set(all.filter((r) => r.role === "movie" && r.watched_earlier).map((r) => r.movie.id));
  const ratings = all.filter((r) => !earlier.has(r.movie.id));
  const movies = ratings.filter((r) => r.role === "movie");
  const actors = ratings.filter((r) => r.role === "actor" && r.person);
  const directors = ratings.filter((r) => r.role === "director" && r.person);

  const avg = movies.length ? Math.round((movies.reduce((n, r) => n + r.score, 0) / movies.length) * 10) / 10 : null;
  const siteScores = await getMovieScores(movies.map((r) => r.movie.id));
  const siteList = movies.map((r) => siteScores.get(r.movie.id)).filter((s): s is { avg: number; count: number } => !!s);
  const siteAvg = siteList.length ? Math.round((siteList.reduce((n, s) => n + s.avg, 0) / siteList.length) * 10) / 10 : null;

  const genres = new Map<string, number>();
  for (const r of movies) for (const g of r.movie.genres ?? []) genres.set(g, (genres.get(g) ?? 0) + 1);
  const topGenre = [...genres.entries()].sort((a, b) => b[1] - a[1])[0];

  // Hot take: biggest gap from the crowd on a movie at least 3 others rated.
  let hotTake: Wrapped["hotTake"] = null;
  for (const r of movies) {
    const s = siteScores.get(r.movie.id);
    if (!s || s.count < 4) continue;
    if (!hotTake || Math.abs(r.score - s.avg) > Math.abs(hotTake.yours - hotTake.site)) {
      hotTake = { title: r.movie.title, image: r.movie.poster_url, yours: r.score, site: s.avg };
    }
  }
  if (hotTake && Math.abs(hotTake.yours - hotTake.site) < 1.5) hotTake = null;

  const byMonth = new Map<number, number>();
  for (const r of ratings) {
    const m = new Date(r.created_at).getUTCMonth();
    byMonth.set(m, (byMonth.get(m) ?? 0) + 1);
  }
  const bm = [...byMonth.entries()].sort((a, b) => b[1] - a[1])[0];

  const pickPerson = (r: UserRating): WrappedPick => ({
    id: r.person!.id,
    title: r.person!.name,
    image: r.person!.profile_url,
    score: r.score,
    detail: r.movie.title,
  });

  return {
    year,
    user: { id: profile.id, name: profile.display_name, avatar_url: profile.avatar_url },
    preview: !!opts.preview,
    movieCount: movies.length,
    hours: Math.round(movies.reduce((n, r) => n + (r.movie.runtime_minutes ?? 110), 0) / 60),
    avgScore: avg,
    siteAvg,
    personality: personality(avg, siteAvg, movies.length),
    topMovies: topBy(movies, 5, (r) => ({ id: r.movie.id, title: r.movie.title, image: r.movie.poster_url, score: r.score, detail: r.movie.release_date?.slice(0, 4) ?? null })),
    topActors: topBy(actors, 3, pickPerson),
    topDirectors: topBy(directors, 3, pickPerson),
    topGenre: topGenre ? { name: topGenre[0], count: topGenre[1] } : null,
    hotTake,
    perfectTens: movies.filter((r) => r.score >= 10).length,
    bestMonth: bm ? { label: MONTHS[bm[0]], count: bm[1] } : null,
    league: await bestLeague(userId, year),
  };
}
