/**
 * Film of the Day: one well-known movie a day, the same for everyone, gone at midnight Eastern.
 * Picked from the Arcade movie pool (curated all-timers plus the catalog), never repeating within
 * a year, and saved on first view so it can't change during the day.
 * SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { getMovieDetails, tmdbImageUrl } from "@/lib/tmdb/client";
import { dailyPuzzle, getArcadePool } from "@/services/arcade-pool.service";
import { ensureMovieFromTmdb } from "@/services/movie-import.service";
import { seededRandom } from "@/utils/goat";
import { easternDay } from "@/utils/streak";

export interface FilmOfDay {
  day: string;
  movieId: string;
  tmdbId: number;
  title: string;
  year: number;
  director: string;
  lead: string;
  backdrop: string;
  poster: string | null;
  tagline: string | null;
  overview: string;
  runtime: number | null;
}

async function pick(day: string): Promise<FilmOfDay | null> {
  const admin = createAdminClient();
  const [pool, recent] = await Promise.all([
    getArcadePool(),
    admin.from("arcade_daily" as never).select("puzzle").eq("game", "film_of_day").order("day", { ascending: false }).limit(365),
  ]);
  const shown = new Set(((recent.data ?? []) as Array<{ puzzle: { tmdbId?: number } }>).map((r) => r.puzzle?.tmdbId).filter(Boolean));
  const thisYear = Number(day.slice(0, 4));
  // Well-known and worth a watch: big hits or acclaimed, out at least a year.
  const options = pool
    .filter((m) => m.tmdbId && !shown.has(m.tmdbId) && m.year < thisYear && (m.adj >= 100 || (m.imdb >= 7.8 && m.rt >= 85)))
    .sort((a, b) => a.id.localeCompare(b.id));
  const rand = seededRandom(`film-of-day:${day}`);
  // A few tries in case a movie has no backdrop on TMDB.
  for (let i = 0; i < 5 && options.length; i++) {
    const m = options.splice(Math.floor(rand() * options.length), 1)[0];
    const d = await getMovieDetails(m.tmdbId!).catch(() => null);
    if (!d?.backdrop_path) continue;
    const movieId = await ensureMovieFromTmdb(m.tmdbId!).catch(() => null);
    if (!movieId) continue;
    return {
      day,
      movieId,
      tmdbId: m.tmdbId!,
      title: m.title,
      year: m.year,
      director: m.director,
      lead: m.lead,
      backdrop: tmdbImageUrl(d.backdrop_path, "w1280"),
      poster: d.poster_path ? tmdbImageUrl(d.poster_path, "w300") : m.poster,
      tagline: (d as { tagline?: string }).tagline || null,
      overview: d.overview,
      runtime: d.runtime,
    };
  }
  return null;
}

/** Today's film (null only if nothing could be picked). */
export async function getFilmOfDay(day = easternDay()): Promise<FilmOfDay | null> {
  return dailyPuzzle("film_of_day", day, () => pick(day), (p) => !!p).catch(() => null);
}

/** How many people rated it today, and what you gave it. */
export async function filmOfDayActivity(movieId: string, userId: string | null): Promise<{ ratedToday: number; mine: number | null; onWatchlist: boolean; watched: boolean }> {
  const admin = createAdminClient();
  // Midnight Eastern, as a UTC timestamp.
  const day = easternDay();
  const offset = new Date(`${day}T12:00:00Z`).toLocaleString("en-US", { timeZone: "America/New_York", timeZoneName: "shortOffset" }).match(/GMT([+-]\d+)/)?.[1] ?? "-5";
  const since = new Date(`${day}T00:00:00${offset.startsWith("-") ? "-" : "+"}${String(Math.abs(Number(offset))).padStart(2, "0")}:00`).toISOString();
  const [today, mine, list, seen] = await Promise.all([
    admin.from("ratings").select("id", { count: "exact", head: true }).eq("movie_id", movieId).eq("role", "movie").gte("created_at", since),
    userId ? admin.from("ratings").select("score").eq("movie_id", movieId).eq("role", "movie").eq("user_id", userId).maybeSingle() : Promise.resolve({ data: null }),
    userId ? admin.from("watchlist").select("movie_id").eq("movie_id", movieId).eq("user_id", userId).maybeSingle() : Promise.resolve({ data: null }),
    userId ? admin.from("watched").select("movie_id").eq("movie_id", movieId).eq("user_id", userId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  return {
    ratedToday: today.count ?? 0,
    mine: (mine.data as { score: number } | null)?.score ?? null,
    onWatchlist: !!list.data,
    watched: !!seen.data,
  };
}
