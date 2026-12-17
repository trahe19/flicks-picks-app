/**
 * The daily background job (Vercel Cron → /api/cron/daily, or the admin
 * "Run now" button). SERVER-ONLY.
 *
 *  1. Sync the season's movie catalog (Mondays, the 1st, or when it's thin)
 *  2. Refresh stats for every rostered movie
 *  3. Capture this month's starting snapshot for rostered movies, lock
 *     lineups for movies that released, save 28-day stats for movies whose
 *     window closed
 *  4. Run trades whose 24h review passed; weekly waivers on Wednesdays
 *  5. Score every month that has started and isn't final; finalize months
 *     whose scoring windows have all closed (28 days after month end)
 */
import { createAdminClient } from "@/lib/supabase/admin";
import {
  syncSeasonCatalog,
  getRosteredMovieIds,
  refreshMovieStats,
  ensureSnapshots,
  type CatalogSyncResult,
} from "@/services/catalog.service";
import { scoreMonth } from "@/services/scoring.service";
import { freezeReleasedLineups, captureWindowStats } from "@/services/lineup.service";
import { processAllWaivers, WAIVER_DAY_UTC } from "@/services/vault.service";
import { processDueTrades } from "@/services/trade.service";
import { currentSeasonYear, currentPeriodStart, periodStartFor, seasonWindow } from "@/utils/season";
import { isMonthFinal } from "@/utils/lineup";

export interface DailyJobResult {
  season: number;
  catalog?: CatalogSyncResult;
  statsRefreshed: number;
  snapshotsCreated: number;
  lineupsFrozen: number;
  windowsCaptured: number;
  tradesExecuted: number;
  waivers?: { guilds: number; awarded: number };
  live: Array<{ season: number; month: number; scored: number }>;
  finalized: Array<{ season: number; month: number; scored: number }>;
  errors: string[];
}

const MIN_CATALOG_SIZE = 60;

export async function runDailyJob(opts: { forceCatalog?: boolean; forceWaivers?: boolean } = {}): Promise<DailyJobResult> {
  const admin = createAdminClient();
  const now = new Date();
  const season = currentSeasonYear();
  // In April and May, last season's March movies are still inside their 28-day window.
  const activeSeasons = [4, 5].includes(now.getUTCMonth() + 1) ? [season, season - 1] : [season];
  const result: DailyJobResult = {
    season,
    statsRefreshed: 0,
    snapshotsCreated: 0,
    lineupsFrozen: 0,
    windowsCaptured: 0,
    tradesExecuted: 0,
    live: [],
    finalized: [],
    errors: [],
  };

  // 1. Catalog
  try {
    const { from, to } = seasonWindow(season);
    const { count } = await admin
      .from("movies")
      .select("id", { count: "exact", head: true })
      .gte("release_date", from)
      .lte("release_date", to);
    const due = opts.forceCatalog || now.getUTCDay() === 1 || now.getUTCDate() === 1 || (count ?? 0) < MIN_CATALOG_SIZE;
    if (due) {
      result.catalog = await syncSeasonCatalog(season);
      result.errors.push(...result.catalog.errors.slice(0, 10));
    }
  } catch (e) {
    result.errors.push(`catalog: ${msg(e)}`);
  }

  // 2 + 3. Stats and snapshots for rostered movies
  try {
    const rostered = [...new Set((await Promise.all(activeSeasons.map((s) => getRosteredMovieIds(s)))).flat())];
    const stats = await refreshMovieStats(rostered);
    result.statsRefreshed = stats.refreshed;
    result.errors.push(...stats.errors.slice(0, 10));
    result.snapshotsCreated = await ensureSnapshots(currentPeriodStart(now), rostered);
    result.windowsCaptured = await captureWindowStats(rostered);
  } catch (e) {
    result.errors.push(`stats: ${msg(e)}`);
  }
  try {
    for (const s of activeSeasons) result.lineupsFrozen += await freezeReleasedLineups(s);
  } catch (e) {
    result.errors.push(`lineups: ${msg(e)}`);
  }

  // 4. Trades and waivers (before scoring so rosters are current)
  try {
    result.tradesExecuted = await processDueTrades(undefined, now);
  } catch (e) {
    result.errors.push(`trades: ${msg(e)}`);
  }
  if (opts.forceWaivers || now.getUTCDay() === WAIVER_DAY_UTC) {
    try {
      result.waivers = await processAllWaivers(now);
    } catch (e) {
      result.errors.push(`waivers: ${msg(e)}`);
    }
  }

  // 5. Score every started, unfinished month; finalize the ones whose windows all closed
  try {
    const { data: open } = await admin.from("matchups").select("season_year, month").eq("is_final", false);
    const today = now.toISOString().slice(0, 10);
    const pending = [...new Set((open ?? []).map((m) => `${m.season_year}:${m.month}`))]
      .map((k) => k.split(":").map(Number) as [number, number])
      .filter(([s, m]) => periodStartFor(s, m) <= today);
    for (const [s, m] of pending) {
      const final = isMonthFinal(s, m, now);
      const r = await scoreMonth(s, m, { final });
      (final ? result.finalized : result.live).push({ season: s, month: m, scored: r.scored });
      result.errors.push(...r.failed.map((f) => `${final ? "final" : "live"} ${s}/${m} ${f.matchupId}: ${f.error}`));
    }
  } catch (e) {
    result.errors.push(`scoring: ${msg(e)}`);
  }

  return result;
}

function msg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
