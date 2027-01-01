/**
 * Movie catalog + stats pipeline. SERVER-ONLY (service-role client).
 *
 * - syncSeasonCatalog: pulls the season's US theatrical releases from TMDB
 *   into `movies` (the draft pool).
 * - refreshMovieStats: refreshes box office / awards / ratings for movies
 *   (TMDB for budget + popularity, OMDB for domestic box office, RT / Metacritic /
 *   IMDb and Oscar / Golden Globe counts).
 * - ensureSnapshots: freezes stats at the start of each month so monthly
 *   matchups only score what a movie earned during that month.
 */
import { inTodaysDollars } from "@/utils/inflation";
import { moviePoints } from "@/utils/scoring-rules";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  discoverTheatricalReleases,
  getGenreMap,
  getMovieDetails,
  usReleaseKind,
  usTheatricalDate,
  tmdbPosterUrl,
  discoverByYear,
} from "@/lib/tmdb/client";
import {
  getMovieByImdbId,
  parseAwards,
  parseMajorAwards,
  parseBoxOffice,
  extractRtScore,
  extractMetaScore,
  extractImdbRating,
} from "@/lib/omdb/client";
import { mapLimit } from "@/utils/async";
import { saveCredits, syncSeasonCredits } from "@/services/talent-catalog.service";
import { seasonWindow, currentPeriodStart } from "@/utils/season";
import type { MovieStatsRow, MovieWindowStatsRow } from "@/types/database";

const MAX_DISCOVER_PAGES = 10; // 20 movies per page → up to 200 per season
const DETAILS_BATCH = 120;     // TMDB detail lookups per run (imdb ids, runtime)

export interface CatalogSyncResult {
  discovered: number;
  upserted: number;
  detailsFilled: number;
  errors: string[];
}

const RELEASE_CHECK_BATCH = 150;

export async function syncSeasonCatalog(
  seasonYear: number,
  /** Any date range instead of the April–December season (the Monthly Challenge runs all year). */
  window?: { from: string; to: string }
): Promise<CatalogSyncResult> {
  const admin = createAdminClient();
  const { from, to } = window ?? seasonWindow(seasonYear);
  const genres = await getGenreMap();
  const errors: string[] = [];

  // Pass 1: the whole season's biggest movies. Pass 2: everything still to come
  // this season (from the start of this month), so mid-season drafts have a
  // deep pool of upcoming releases rather than mostly already-released hits.
  const monthStart = currentPeriodStart();
  const windows: Array<[string, string]> = [[from, to]];
  if (monthStart > from && monthStart <= to) windows.push([monthStart, to]);

  const rows: Array<Record<string, unknown>> = [];
  for (const [winFrom, winTo] of windows)
  for (let page = 1; page <= MAX_DISCOVER_PAGES; page++) {
    const data = await discoverTheatricalReleases(winFrom, winTo, page);
    for (const m of data.results) {
      if (!m.release_date || !m.title) continue;
      rows.push({
        tmdb_id: m.id,
        title: m.title,
        release_date: m.release_date,
        release_year: Number(m.release_date.slice(0, 4)),
        poster_url: m.poster_path ? tmdbPosterUrl(m.poster_path, "w342") : null,
        backdrop_url: m.backdrop_path ? tmdbPosterUrl(m.backdrop_path, "w500") : null,
        overview: m.overview || null,
        genres: m.genre_ids.map((g) => genres.get(g)).filter(Boolean),
        popularity: Math.round((m.popularity ?? 0) * 100) / 100,
        original_language: m.original_language ?? null,
      });
    }
    if (page >= data.total_pages) break;
  }

  // Dedupe by tmdb_id (TMDB pages can overlap while popularity shifts)
  const unique = [...new Map(rows.map((r) => [r.tmdb_id, r])).values()];

  let upserted = 0;
  for (let i = 0; i < unique.length; i += 100) {
    const chunk = unique.slice(i, i + 100);
    // Movies whose US date we've already confirmed keep it: discover returns TMDB's
    // primary (often festival) date, which would undo the correction.
    const { data: checked } = await admin
      .from("movies")
      .select("tmdb_id")
      .in("tmdb_id", chunk.map((r) => r.tmdb_id as number))
      .not("release_checked_at", "is", null);
    const keep = new Set((checked ?? []).map((c) => c.tmdb_id));
    const fresh = chunk.filter((r) => !keep.has(r.tmdb_id as number));
    const known = chunk
      .filter((r) => keep.has(r.tmdb_id as number))
      .map(({ release_date: _d, release_year: _y, ...rest }) => rest); // eslint-disable-line @typescript-eslint/no-unused-vars
    for (const part of [fresh, known]) {
      if (!part.length) continue;
      const { error, count } = await admin
        .from("movies")
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .upsert(part as any, { onConflict: "tmdb_id", count: "exact" });
      if (error) errors.push(`upsert: ${error.message}`);
      else upserted += count ?? part.length;
    }
  }

  // Confirm US theatrical dates (and wide/limited/none) for upcoming movies, most anticipated first.
  const check = await confirmUsReleases(RELEASE_CHECK_BATCH);
  errors.push(...check.errors);

  // Older rows imported before we stored the language: look it up so the English-only
  // filter doesn't hide English movies (or let foreign ones through).
  const { data: noLang } = await admin
    .from("movies")
    .select("id, tmdb_id")
    .is("original_language", null)
    .not("tmdb_id", "is", null)
    .limit(250);
  const { errors: langErrors } = await mapLimit(noLang ?? [], 6, async (m) => {
    const d = await getMovieDetails(m.tmdb_id as number);
    await admin.from("movies").update({ original_language: d.original_language ?? "xx" }).eq("id", m.id);
    return true;
  });
  langErrors.forEach((e) => errors.push(`language ${e.item.tmdb_id}: ${e.error}`));

  // Fill imdb_id / runtime (needed for OMDB) and studio for movies that don't have them yet
  const { data: missing } = await admin
    .from("movies")
    .select("id, tmdb_id")
    .or("imdb_id.is.null,studio.is.null")
    .not("tmdb_id", "is", null)
    .gte("release_date", from)
    .lte("release_date", to)
    .order("popularity", { ascending: false })
    .limit(DETAILS_BATCH);

  const { results, errors: detailErrors } = await mapLimit(missing ?? [], 6, async (m) => {
    const d = await getMovieDetails(m.tmdb_id as number);
    const { error } = await admin
      .from("movies")
      .update({
        imdb_id: d.imdb_id || null,
        runtime_minutes: d.runtime ?? null,
        studio: d.production_companies?.[0]?.name ?? "", // "" = looked up, none listed
      })
      .eq("id", m.id);
    if (error) throw new Error(error.message);
    return true;
  });
  detailErrors.forEach((e) => errors.push(`details ${e.item.tmdb_id}: ${e.error}`));

  // Top-billed cast + directors for any season movie still missing them (talent draft).
  const credits = await syncSeasonCredits(seasonYear, window);
  errors.push(...credits.errors.slice(0, 10));

  return { discovered: rows.length, upserted, detailsFilled: results.length, errors };
}

/**
 * Check upcoming movies against TMDB's US release dates: move release_date to the US
 * theatrical date and record whether it's a wide, limited or no US release. Unchecked
 * movies first, then anything not checked in a week. Returns how many are still unchecked.
 */
export async function confirmUsReleases(limit = 150): Promise<{ checked: number; remaining: number; errors: string[] }> {
  const admin = createAdminClient();
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const today = new Date().toISOString().slice(0, 10);
  const base = () => admin.from("movies").select("id, tmdb_id", { count: "exact" }).not("tmdb_id", "is", null).gte("release_date", today);
  const { data: fresh } = await base().is("us_release", null).order("popularity", { ascending: false }).limit(limit);
  let rows = fresh ?? [];
  if (rows.length < limit) {
    const { data: stale } = await base()
      .not("us_release", "is", null)
      .or(`release_checked_at.is.null,release_checked_at.lt.${weekAgo}`)
      .order("popularity", { ascending: false })
      .limit(limit - rows.length);
    rows = [...rows, ...(stale ?? [])];
  }
  const { results, errors } = await mapLimit(rows, 6, async (m) => {
    const d = await getMovieDetails(m.tmdb_id as number, true);
    const us = usTheatricalDate(d);
    await admin
      .from("movies")
      .update({
        ...(us ? { release_date: us, release_year: Number(us.slice(0, 4)) } : {}),
        us_release: usReleaseKind(d),
        release_checked_at: new Date().toISOString(),
      })
      .eq("id", m.id);
    await saveCredits(admin, m.id, d); // cast billing can change before release
    return true;
  });
  const { count } = await base().is("us_release", null).limit(1);
  return { checked: results.length, remaining: count ?? 0, errors: errors.slice(0, 5).map((e) => `release date ${e.item.tmdb_id}: ${e.error}`) };
}

/**
 * Past seasons never had their US release checked (that check only ran for upcoming movies), so
 * streaming-only titles and re-releases slipped into sim and mock draft pools. This classifies
 * movies from 2000 on that could be in a pool, most popular first. It only records the release
 * kind: past movies keep their dates, so seasons already played don't shift.
 */
export async function classifyPastReleases(limit = 400, deadline = Date.now() + 60_000): Promise<{ checked: number; remaining: number; errors: string[] }> {
  const admin = createAdminClient();
  const today = new Date().toISOString().slice(0, 10);
  const base = () =>
    admin
      .from("movies")
      .select("id, tmdb_id", { count: "exact" })
      .not("tmdb_id", "is", null)
      .is("us_release", null)
      .eq("original_language", "en")
      .gte("release_date", "2000-01-01")
      .lt("release_date", today)
      .gte("popularity", 2);
  const { data } = await base().order("popularity", { ascending: false }).limit(limit);
  const { results, errors } = await mapLimit(data ?? [], 8, async (m) => {
    if (Date.now() > deadline) return false;
    const d = await getMovieDetails(m.tmdb_id as number, true).catch((e: unknown) => {
      if (/\b404\b/.test(String(e))) return null;
      throw e;
    });
    await admin
      .from("movies")
      .update({ us_release: d ? usReleaseKind(d) : "none", release_checked_at: new Date().toISOString() })
      .eq("id", m.id);
    return true;
  });
  const { count } = await base().limit(1);
  return { checked: results.filter(Boolean).length, remaining: count ?? 0, errors: errors.slice(0, 3).map((e) => `release kind ${e.item.tmdb_id}: ${e.error}`) };
}

/**
 * A movie's FlicksPoints exactly as the game scores it: the frozen first-4-weeks
 * numbers once that window has closed (final), otherwise the latest numbers.
 */
async function storeFantasyPoints(admin: ReturnType<typeof createAdminClient>, movieIds: string[]): Promise<number> {
  let done = 0;
  for (let i = 0; i < movieIds.length; i += 300) {
    const ids = movieIds.slice(i, i + 300);
    const [{ data: cur }, { data: win }, { data: dates }] = await Promise.all([
      admin.from("movie_stats").select("*").in("movie_id", ids),
      admin.from("movie_window_stats").select("*").in("movie_id", ids),
      admin.from("movies").select("id, release_date").in("id", ids),
    ]);
    const frozen = new Map(((win ?? []) as MovieWindowStatsRow[]).map((w) => [w.movie_id, w]));
    const yearOf = new Map((dates ?? []).map((m) => [m.id, m.release_date ? Number(m.release_date.slice(0, 4)) : null]));
    // No FlicksPoints until a movie is out (early reviews or award buzz don't count yet).
    const today = new Date().toISOString().slice(0, 10);
    const unreleased = new Set((dates ?? []).filter((m) => !m.release_date || m.release_date > today).map((m) => m.id));
    await mapLimit((cur ?? []) as MovieStatsRow[], 10, async (s) => {
      if (unreleased.has(s.movie_id)) {
        await admin.from("movies").update({ fantasy_points: null }).eq("id", s.movie_id);
        return true;
      }
      const w = frozen.get(s.movie_id);
      // Older movies are scored on their box office in today's dollars.
      const total = moviePoints(inTodaysDollars(w ?? s, yearOf.get(s.movie_id)), true).total;
      await admin.from("movies").update({ fantasy_points: total }).eq("id", s.movie_id);
      return true;
    });
    done += (cur ?? []).length;
  }
  return done;
}

/** Store FlicksPoints on every movie that has stats (rankings and sorting). */
export async function recomputeFantasyPoints(): Promise<number> {
  const admin = createAdminClient();
  const ids: string[] = [];
  for (let page = 0; page < 100; page++) {
    const { data } = await admin.from("movie_stats").select("movie_id").order("movie_id").range(page * 1000, page * 1000 + 999);
    ids.push(...(data ?? []).map((r) => r.movie_id));
    if ((data ?? []).length < 1000) break;
  }
  return storeFantasyPoints(admin, ids);
}

/**
 * Load box office and reviews for a past year's movies (so every year can be ranked by
 * FlicksPoints). Skips movies that already have stats. Returns how many are left.
 */
export async function loadYearStats(year: number, batch = 25): Promise<{ loaded: number; remaining: number; errors: string[] }> {
  const admin = createAdminClient();
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await admin
    .from("movies")
    .select("id, movie_stats(movie_id)")
    .gte("release_date", `${year}-01-01`)
    .lte("release_date", `${year}-12-31`)
    .lte("release_date", today)
    .eq("original_language", "en")
    .not("tmdb_id", "is", null)
    .order("popularity", { ascending: false })
    .limit(2000);
  type R = { id: string; movie_stats: { movie_id: string } | { movie_id: string }[] | null };
  const todo = ((data ?? []) as unknown as R[]).filter((r) => !r.movie_stats || (Array.isArray(r.movie_stats) && !r.movie_stats.length)).map((r) => r.id);
  const chunk = todo.slice(0, batch);
  const res = await refreshMovieStats(chunk);
  // Lead actors and directors too, so the year's talent can be ranked.
  const { data: tm } = chunk.length ? await admin.from("movies").select("id, tmdb_id").in("id", chunk) : { data: [] };
  await mapLimit(tm ?? [], 6, async (m) => {
    await saveCredits(admin, m.id, await getMovieDetails(m.tmdb_id as number, true));
    return true;
  });
  return { loaded: res.refreshed, remaining: Math.max(0, todo.length - chunk.length), errors: res.errors.slice(0, 3) };
}

/**
 * Daily, within the free movie-data limit: keep filling in past years' scoring stats
 * (newest years first) until `maxMovies` are loaded, the deadline passes, or the data
 * source says stop.
 */
/**
 * The most popular released movies (any year) that still have no stats: these are the ones people
 * actually open, so they go first.
 */
async function loadPopularStats(batch: number): Promise<{ loaded: number; remaining: number; errors: string[] }> {
  const admin = createAdminClient();
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await admin
    .from("movies")
    .select("id, movie_stats(movie_id)")
    .lte("release_date", today)
    .eq("original_language", "en")
    .not("tmdb_id", "is", null)
    .order("popularity", { ascending: false })
    .limit(4000);
  type R = { id: string; movie_stats: { movie_id: string } | { movie_id: string }[] | null };
  const todo = ((data ?? []) as unknown as R[]).filter((r) => !r.movie_stats || (Array.isArray(r.movie_stats) && !r.movie_stats.length)).map((r) => r.id);
  const chunk = todo.slice(0, batch);
  const res = await refreshMovieStats(chunk);
  // Cast and director too, so actor/director stat rankings include these movies.
  const { data: tm } = chunk.length ? await admin.from("movies").select("id, tmdb_id").in("id", chunk) : { data: [] };
  await mapLimit(tm ?? [], 6, async (m) => {
    await saveCredits(admin, m.id, await getMovieDetails(m.tmdb_id as number, true));
    return true;
  });
  return { loaded: res.refreshed, remaining: Math.max(0, todo.length - chunk.length), errors: res.errors.slice(0, 3) };
}

/** OMDb out of lookups or refusing the key: the only errors that should end a run early. */
function omdbStop(errors: string[]): string | undefined {
  const e = errors.find((x) => /OMDB:/.test(x));
  return e?.replace(/apikey=[^&\s]+/gi, "apikey=…");
}

export async function loadPastStats(maxMovies: number, deadline: number): Promise<{ loaded: number; year: number | null; stoppedBy?: string }> {
  let loaded = 0;
  let year: number | null = null;
  // Most popular movies first, whatever the year.
  while (loaded < maxMovies * 0.7 && Date.now() < deadline) {
    const r = await loadPopularStats(Math.min(25, maxMovies - loaded));
    loaded += r.loaded;
    if (omdbStop(r.errors)) return { loaded, year, stoppedBy: omdbStop(r.errors) };
    if (!r.remaining || !r.loaded) break;
  }
  for (let y = new Date().getUTCFullYear(); y >= 1980 && loaded < maxMovies && Date.now() < deadline; y--) {
    year = y;
    for (let i = 0; i < 100 && loaded < maxMovies && Date.now() < deadline; i++) {
      const r = await loadYearStats(y, Math.min(25, maxMovies - loaded));
      loaded += r.loaded;
      if (omdbStop(r.errors)) return { loaded, year, stoppedBy: omdbStop(r.errors) };
      if (!r.remaining || !r.loaded) break;
    }
  }
  return { loaded, year };
}

/** Distinct movie ids that are on any roster for the season. */
export async function getRosteredMovieIds(seasonYear: number): Promise<string[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("roster_movies")
    .select("movie_id, rosters!inner(season_year)")
    .eq("rosters.season_year", seasonYear);
  return [...new Set((data ?? []).map((r) => r.movie_id))];
}

export async function refreshMovieStats(
  movieIds: string[]
): Promise<{ refreshed: number; errors: string[] }> {
  if (movieIds.length === 0) return { refreshed: 0, errors: [] };
  const admin = createAdminClient();
  const { data: movies } = await admin
    .from("movies")
    .select("id, tmdb_id, imdb_id, release_date")
    .in("id", movieIds);

  const today = new Date().toISOString().slice(0, 10);

  const { results, errors } = await mapLimit(movies ?? [], 5, async (m) => {
    // Unreleased movies: no box office/reviews yet, but keep the US opening date
    // current — studios move dates, and the movie must follow (it's an "injury").
    if (m.release_date && m.release_date > today) {
      if (!m.tmdb_id) return false;
      const d = await getMovieDetails(m.tmdb_id, true);
      const us = usTheatricalDate(d);
      await admin
        .from("movies")
        .update({
          ...(us ? { release_date: us, release_year: Number(us.slice(0, 4)) } : {}),
          us_release: usReleaseKind(d),
          ...(d.popularity !== undefined ? { popularity: Math.round(d.popularity * 100) / 100 } : {}),
          release_checked_at: new Date().toISOString(),
        })
        .eq("id", m.id);
      return false;
    }

    let imdbId = m.imdb_id;
    let budget: number | null = null;
    // TMDB's worldwide gross: kept apart, never used for guild points (see the column's note).
    let world: number | null = null;
    let popularity: number | null = null;

    // A movie TMDB has since removed (404) still gets its OMDb numbers and a stats row, so it can't
    // sit at the front of the queue failing every hour.
    const d = m.tmdb_id
      ? await getMovieDetails(m.tmdb_id, true).catch((e: unknown) => {
          if (/\b404\b/.test(String(e))) return null;
          throw e;
        })
      : null;
    if (d) {
      budget = d.budget > 0 ? d.budget : null;
      world = d.revenue > 0 ? d.revenue : null;
      popularity = d.popularity ?? null;
      const us = usTheatricalDate(d);
      if (us && us !== m.release_date) {
        await admin.from("movies").update({ release_date: us, release_year: Number(us.slice(0, 4)), release_checked_at: new Date().toISOString() }).eq("id", m.id);
      }
      imdbId = imdbId ?? d.imdb_id ?? null;
    }

    const stats: Omit<MovieStatsRow, "updated_at"> = {
      movie_id: m.id,
      box_office_usd: null,
      budget_usd: budget,
      award_wins: 0,
      award_nominations: 0,
      rt_score: null,
      meta_score: null,
      imdb_rating: null,
      audience_score: null,
    };

    if (imdbId) {
      const o = await getMovieByImdbId(imdbId, true);
      if (o) {
        // Scoring uses US (domestic) box office from OMDB — consistent and free.
        // TMDB's worldwide revenue is crowd-edited and lags, so it isn't used for points.
        stats.box_office_usd = parseBoxOffice(o.BoxOffice) ?? null;
        const awards = parseAwards(o.Awards);
        stats.award_wins = awards.wins;
        stats.award_nominations = awards.nominations;
        const major = parseMajorAwards(o.Awards);
        // Auto-fill Oscars/Globes unless an admin has entered them by hand.
        const { data: existing } = await admin.from("movie_awards").select("manual").eq("movie_id", m.id).maybeSingle();
        if (!existing?.manual) {
          await admin.from("movie_awards").upsert(
            { movie_id: m.id, ...major, updated_at: new Date().toISOString() },
            { onConflict: "movie_id" }
          );
        }
        stats.rt_score = extractRtScore(o.Ratings ?? []);
        stats.meta_score = extractMetaScore(o);
        stats.imdb_rating = extractImdbRating(o);
      }
    }

    const row = { ...stats, updated_at: new Date().toISOString() };
    let { error } = await admin
      .from("movie_stats")
      .upsert({ ...row, ...(world !== null ? ({ world_box_office_usd: world } as Record<string, unknown>) : {}) }, { onConflict: "movie_id" });
    // Until the worldwide column exists, save the rest as before.
    if (error && /world_box_office_usd/.test(error.message)) ({ error } = await admin.from("movie_stats").upsert(row, { onConflict: "movie_id" }));
    if (error) throw new Error(error.message);

    const patch: Record<string, unknown> = {};
    if (imdbId && imdbId !== m.imdb_id) patch.imdb_id = imdbId;
    if (popularity !== null) patch.popularity = Math.round(popularity * 100) / 100;
    if (Object.keys(patch).length) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await admin.from("movies").update(patch as any).eq("id", m.id);
    }
    return true;
  });

  await storeFantasyPoints(admin, (movies ?? []).map((m) => m.id));
  return {
    refreshed: results.filter(Boolean).length,
    errors: errors.map((e) => `${e.item.id}: ${e.error}`),
  };
}

/**
 * Freezes current stats as the starting line for `periodStart` for any movie
 * that doesn't have a snapshot for that month yet. Idempotent.
 */
export async function ensureSnapshots(periodStart: string, movieIds: string[]): Promise<number> {
  if (movieIds.length === 0) return 0;
  const admin = createAdminClient();

  const { data: existing } = await admin
    .from("movie_stats_snapshots")
    .select("movie_id")
    .eq("period_start", periodStart)
    .in("movie_id", movieIds);
  const have = new Set((existing ?? []).map((r) => r.movie_id));
  const need = movieIds.filter((id) => !have.has(id));
  if (need.length === 0) return 0;

  const [{ data: stats }, { data: movies }] = await Promise.all([
    admin.from("movie_stats").select("*").in("movie_id", need),
    admin.from("movies").select("id, release_date").in("id", need),
  ]);
  const byId = new Map((stats ?? []).map((s) => [s.movie_id, s]));
  const today = new Date().toISOString().slice(0, 10);
  const released = new Set(
    (movies ?? []).filter((m) => m.release_date && m.release_date <= today).map((m) => m.id)
  );

  // A released movie with no stats yet can't get a starting line (zeros would
  // make its lifetime totals count as this month's gain) — retry next run.
  const ready = need.filter((id) => byId.has(id) || !released.has(id));
  if (ready.length === 0) return 0;

  const rows = ready.map((id) => {
    const s = byId.get(id);
    return {
      movie_id: id,
      period_start: periodStart,
      box_office_usd: s?.box_office_usd ?? null,
      award_wins: s?.award_wins ?? 0,
      award_nominations: s?.award_nominations ?? 0,
      rt_score: s?.rt_score ?? null,
      meta_score: s?.meta_score ?? null,
      imdb_rating: s?.imdb_rating ?? null,
      audience_score: s?.audience_score ?? null,
    };
  });

  const { error } = await admin
    .from("movie_stats_snapshots")
    .upsert(rows, { onConflict: "movie_id,period_start", ignoreDuplicates: true });
  if (error) throw new Error(`snapshots: ${error.message}`);
  return rows.length;
}


/** Oldest year in the browsable movie catalog. */
export const CATALOG_OLDEST_YEAR = 1900;

/** How deep each era goes (20 movies per page). Older years: fewer, better-known movies. */
function backfillPlan(year: number): { pages: number; minVotes: number } {
  if (year >= 2000) return { pages: 25, minVotes: 15 }; // up to 500
  if (year >= 1970) return { pages: 15, minVotes: 20 }; // up to 300
  if (year >= 1930) return { pages: 8, minVotes: 20 }; // up to 160
  return { pages: 4, minVotes: 10 }; // silent era: up to 80
}

/**
 * Loads one past year's US theatrical, English-language releases (most popular first, skipping
 * titles almost nobody saw) so the Movies browser covers every year back to 2015.
 * Safe to re-run: rows already saved keep their confirmed US date.
 */
export async function backfillYear(year: number): Promise<{ year: number; saved: number; errors: string[] }> {
  const admin = createAdminClient();
  const genres = await getGenreMap();
  const errors: string[] = [];
  const rows: Array<Record<string, unknown>> = [];
  const plan = backfillPlan(year);
  for (let page = 1; page <= plan.pages; page++) {
    // Modern years: US theatrical releases. Before 2000, TMDB rarely has US theatrical dates, so use first release.
    const data =
      year >= 2000
        ? await discoverTheatricalReleases(`${year}-01-01`, `${year}-12-31`, page, plan.minVotes)
        : await discoverByYear(year, page, plan.minVotes);
    for (const m of data.results) {
      if (!m.release_date || !m.title) continue;
      rows.push({
        tmdb_id: m.id,
        title: m.title,
        release_date: m.release_date,
        release_year: Number(m.release_date.slice(0, 4)),
        poster_url: m.poster_path ? tmdbPosterUrl(m.poster_path, "w342") : null,
        backdrop_url: m.backdrop_path ? tmdbPosterUrl(m.backdrop_path, "w500") : null,
        overview: m.overview || null,
        genres: m.genre_ids.map((g) => genres.get(g)).filter(Boolean),
        popularity: Math.round((m.popularity ?? 0) * 100) / 100,
        original_language: m.original_language ?? null,
      });
    }
    if (page >= data.total_pages) break;
  }
  const unique = [...new Map(rows.map((r) => [r.tmdb_id, r])).values()];
  let saved = 0;
  for (let i = 0; i < unique.length; i += 100) {
    const chunk = unique.slice(i, i + 100);
    const { data: checked } = await admin
      .from("movies")
      .select("tmdb_id")
      .in("tmdb_id", chunk.map((r) => r.tmdb_id as number))
      .not("release_checked_at", "is", null);
    const keep = new Set((checked ?? []).map((c) => c.tmdb_id));
    const fresh = chunk.filter((r) => !keep.has(r.tmdb_id as number));
    const known = chunk
      .filter((r) => keep.has(r.tmdb_id as number))
      .map(({ release_date: _d, release_year: _y, ...rest }) => rest); // eslint-disable-line @typescript-eslint/no-unused-vars
    for (const part of [fresh, known]) {
      if (!part.length) continue;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error, count } = await admin.from("movies").upsert(part as any, { onConflict: "tmdb_id", count: "exact" });
      if (error) errors.push(error.message);
      else saved += count ?? part.length;
    }
  }
  return { year, saved, errors };
}

/** How many movies the catalog has per year (admin progress view). */
export async function catalogCounts(): Promise<Record<number, number>> {
  const admin = createAdminClient();
  const out: Record<number, number> = {};
  const now = new Date().getUTCFullYear();
  await Promise.all(
    Array.from({ length: now + 1 - CATALOG_OLDEST_YEAR + 1 }, (_, i) => CATALOG_OLDEST_YEAR + i).map(async (y) => {
      const { count } = await admin.from("movies").select("id", { count: "exact", head: true }).eq("release_year", y);
      out[y] = count ?? 0;
    })
  );
  return out;
}

/**
 * Cast and directors for released English-language movies that don't have them yet, most popular
 * first. TMDB only (no daily cap), so this runs as long as the time allows.
 */
export async function loadPopularCredits(max: number, deadline: number): Promise<{ filled: number; remaining: boolean }> {
  const admin = createAdminClient();
  const today = new Date().toISOString().slice(0, 10);
  let filled = 0;
  while (filled < max && Date.now() < deadline) {
    const { data } = await admin
      .from("movies")
      .select("id, tmdb_id")
      .is("credits_checked_at", null)
      .eq("original_language", "en")
      .not("tmdb_id", "is", null)
      .lte("release_date", today)
      .order("popularity", { ascending: false })
      .limit(Math.min(40, max - filled));
    const batch = data ?? [];
    if (!batch.length) return { filled, remaining: false };
    const done = await mapLimit(batch, 8, async (m) => {
      try {
        await saveCredits(admin, m.id, await getMovieDetails(m.tmdb_id as number, true));
        return true;
      } catch {
        // Don't retry a broken one forever: mark it checked.
        await admin.from("movies").update({ credits_checked_at: new Date().toISOString() }).eq("id", m.id);
        return false;
      }
    });
    filled += done.results.filter(Boolean).length;
  }
  return { filled, remaining: true };
}
