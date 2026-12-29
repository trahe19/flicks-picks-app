/**
 * The daily background job (Vercel Cron → /api/cron/daily, or the admin
 * "Run now" button). SERVER-ONLY.
 *
 *  1. Sync the season's movie catalog (Mondays, the 1st, or when it's thin)
 *  2. Refresh stats for every rostered movie
 *  3. Capture this month's starting snapshot for rostered movies, lock
 *     lineups for movies that released, save 28-day stats for movies whose
 *     window closed
 *  4. Run trades whose 24h review passed; settle Vault bids on Wednesdays
 *  5. Score every month that has started and isn't final; finalize months
 *     whose numbers are all frozen (35 days after month end)
 *  6. Playoffs: brackets, Globes + Oscar scoring, advancing winners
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
import { freezeTalentStarts, getTalentMovieIds, bankFinishedRoster } from "@/services/talent.service";
import { processAllBids, BID_DAY_UTC } from "@/services/vault.service";
import { processDueTrades } from "@/services/trade.service";
import { runPlayoffs } from "@/services/playoff.service";
import { runChallengeJob } from "@/services/challenge.service";
import { runReleaseNudges, runLineupReminders } from "@/services/notifications.service";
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
  vaultBids?: { guilds: number; awarded: number };
  playoffs?: { created: number; scored: number };
  challenge?: { pool: string; scored: string[] };
  nudges?: number;
  live: Array<{ season: number; month: number; scored: number }>;
  finalized: Array<{ season: number; month: number; scored: number }>;
  errors: string[];
}

const MIN_CATALOG_SIZE = 60;

export async function runDailyJob(opts: { forceCatalog?: boolean; forceBids?: boolean } = {}): Promise<DailyJobResult> {
  const admin = createAdminClient();
  const now = new Date();
  const season = currentSeasonYear();
  // January–March: last season's movies still need stats (December windows) and awards (playoffs).
  const activeSeasons = now.getUTCMonth() + 1 <= 3 ? [season, season - 1] : [season];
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
    // From October on, also load next season so guilds can draft it early.
    if (now.getUTCMonth() + 1 >= 10 && (due || opts.forceCatalog)) {
      const next = await syncSeasonCatalog(season + 1);
      result.errors.push(...next.errors.slice(0, 10));
      if (result.catalog) {
        result.catalog.upserted += next.upserted;
        result.catalog.detailsFilled += next.detailsFilled;
      }
    }
  } catch (e) {
    result.errors.push(`catalog: ${msg(e)}`);
  }

  // 2 + 3. Stats and snapshots for rostered movies
  try {
    // Movies on rosters, plus movies whose top-billed actors/directors are on rosters (talent scores off them).
    const rostered = [
      ...new Set(
        (await Promise.all(activeSeasons.flatMap((s) => [getRosteredMovieIds(s), getTalentMovieIds(s)]))).flat()
      ),
    ];
    const stats = await refreshMovieStats(rostered);
    result.statsRefreshed = stats.refreshed;
    result.errors.push(...stats.errors.slice(0, 10));
    result.snapshotsCreated = await ensureSnapshots(currentPeriodStart(now), rostered);
    result.windowsCaptured = await captureWindowStats(rostered);
  } catch (e) {
    result.errors.push(`stats: ${msg(e)}`);
  }
  try {
    for (const s of activeSeasons) {
      result.lineupsFrozen += await freezeReleasedLineups(s, { now });
      result.lineupsFrozen += await freezeTalentStarts(s, { now });
      await bankFinishedRoster(s, { now });
    }
  } catch (e) {
    result.errors.push(`lineups: ${msg(e)}`);
  }

  // 4. Trades and waivers (before scoring so rosters are current)
  try {
    result.tradesExecuted = await processDueTrades(undefined, now);
  } catch (e) {
    result.errors.push(`trades: ${msg(e)}`);
  }
  if (opts.forceBids || now.getUTCDay() === BID_DAY_UTC) {
    try {
      result.vaultBids = await processAllBids(now);
    } catch (e) {
      result.errors.push(`vault bids: ${msg(e)}`);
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

  // 5a. Box Office Calls: opening weekends from Wikipedia (admins can still enter or correct one).
  try {
    const { syncOpeningWeekends } = await import("@/services/predictions.service");
    await syncOpeningWeekends(now);
  } catch (e) {
    result.errors.push(`openings: ${msg(e)}`);
  }

  // 5b. Oscars: nominees from announcement day, the full winner list the days after the show
  // (the ballot page also refreshes them live on the night).
  try {
    const { ballotSeason } = await import("@/services/ballots.service");
    const { nominationsOut, syncOscars } = await import("@/services/oscars-sync.service");
    const { awardsDates } = await import("@/services/playoff.service");
    const season = ballotSeason(now);
    const show = new Date(`${awardsDates(season).oscars}T00:00:00Z`).getTime();
    const { count } = await (await import("@/lib/supabase/admin")).createAdminClient()
      .from("award_results").select("id", { count: "exact", head: true }).eq("season_year", season).eq("show", "oscars");
    if (nominationsOut(season, now) && (!count || (now.getTime() > show && now.getTime() < show + 4 * 86_400_000))) {
      const r = await syncOscars(season);
      if (r.unmatched.length) result.errors.push(`oscars unmatched: ${r.unmatched.slice(0, 5).join("; ")}`);
    }
  } catch (e) {
    result.errors.push(`oscars: ${msg(e)}`);
  }

  // 6. Playoffs (awards season): create brackets, score Globes/Oscars, advance winners
  try {
    result.playoffs = await runPlayoffs(now);
  } catch (e) {
    result.errors.push(`playoffs: ${msg(e)}`);
  }

  // Notification bell: release-day nudges and "rate it" reminders.
  try {
    result.nudges = (await runReleaseNudges(now)) + (await runLineupReminders(now));
  } catch (e) {
    result.errors.push(`nudges: ${msg(e)}`);
  }

  // Arcade Monthly Challenge: next month's pool, and scores for months still settling.
  try {
    result.challenge = await runChallengeJob(now);
  } catch (e) {
    result.errors.push(`challenge: ${msg(e)}`);
  }

  return result;
}

function msg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
