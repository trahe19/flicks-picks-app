/**
 * The daily background job (Vercel Cron → /api/cron/daily, or the admin
 * "Run now" button). SERVER-ONLY.
 *
 *  1. Sync the season's movie catalog (Mondays, the 1st, or when it's thin)
 *  2. Refresh stats for every rostered movie
 *  3. Capture this month's starting snapshot for rostered movies
 *  4. Finalize any ended months that aren't locked yet (winners decided)
 *  5. Recompute live scores for the current month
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
import {
  currentSeasonYear,
  currentPeriodStart,
  isSeasonMonthOver,
  seasonWindow,
} from "@/utils/season";

export interface DailyJobResult {
  season: number;
  catalog?: CatalogSyncResult;
  statsRefreshed: number;
  snapshotsCreated: number;
  finalized: Array<{ season: number; month: number; scored: number }>;
  live?: { month: number; scored: number };
  errors: string[];
}

const MIN_CATALOG_SIZE = 60;

export async function runDailyJob(opts: { forceCatalog?: boolean } = {}): Promise<DailyJobResult> {
  const admin = createAdminClient();
  const now = new Date();
  const season = currentSeasonYear();
  const result: DailyJobResult = { season, statsRefreshed: 0, snapshotsCreated: 0, finalized: [], errors: [] };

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
    const rostered = await getRosteredMovieIds(season);
    const stats = await refreshMovieStats(rostered);
    result.statsRefreshed = stats.refreshed;
    result.errors.push(...stats.errors.slice(0, 10));
    result.snapshotsCreated = await ensureSnapshots(currentPeriodStart(now), rostered);
  } catch (e) {
    result.errors.push(`stats: ${msg(e)}`);
  }

  // 4. Finalize every ended month that still has unlocked matchups
  try {
    const { data: open } = await admin.from("matchups").select("season_year, month").eq("is_final", false);
    const pending = [...new Set((open ?? []).map((m) => `${m.season_year}:${m.month}`))]
      .map((k) => k.split(":").map(Number) as [number, number])
      .filter(([s, m]) => isSeasonMonthOver(s, m, now));
    for (const [s, m] of pending) {
      const r = await scoreMonth(s, m, { final: true });
      result.finalized.push({ season: s, month: m, scored: r.scored });
      result.errors.push(...r.failed.map((f) => `final ${s}/${m} ${f.matchupId}: ${f.error}`));
    }
  } catch (e) {
    result.errors.push(`finalize: ${msg(e)}`);
  }

  // 5. Live scores for the current month
  try {
    const month = now.getUTCMonth() + 1;
    const r = await scoreMonth(season, month, { final: false });
    result.live = { month, scored: r.scored };
    result.errors.push(...r.failed.map((f) => `live ${f.matchupId}: ${f.error}`));
  } catch (e) {
    result.errors.push(`live: ${msg(e)}`);
  }

  return result;
}

function msg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
