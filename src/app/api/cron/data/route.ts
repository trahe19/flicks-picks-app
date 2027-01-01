import { NextResponse } from "next/server";

/**
 * Hourly data job (run by the GitHub Actions workflow .github/workflows/data-refresh.yml, since
 * Vercel's free plan allows only two daily crons). Each run, in the time a function gets:
 *  1. Box office and reviews from OMDb, if OMDB_HOURLY_BUDGET is set (a cap per run; the paid
 *     $1 OMDb tier allows 100,000 a day). Gets the first ~2.5 minutes.
 *  2. Cast and directors for the most popular movies still missing them (TMDB, no daily cap).
 *  3. One catalog year refreshed from TMDB, cycling this year → 1930 (new movies, posters,
 *     popularity), so the whole catalog is re-swept every few days.
 * Before all of that, Box Office Call actuals: any opening weekend that's over and now reported, so
 * calls score within the hour instead of waiting for the evening job.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const started = Date.now();
  const { loadPopularCredits, backfillYear, loadPastStats, classifyPastReleases } = await import("@/services/catalog.service");
  const out: Record<string, unknown> = {};

  // Box Office Call results first: only a handful of movies, and players are waiting on them.
  const { syncOpeningWeekends } = await import("@/services/predictions.service");
  out.openings = await syncOpeningWeekends().catch((e) => ({ error: String(e) }));

  // Past movies' US release kind (theatrical vs streaming-only or re-release), until all are checked.
  out.releases = await classifyPastReleases(400, started + 50_000).catch((e) => ({ error: String(e) }));

  // Box office and scores first when a paid OMDb key allows it: they're the scarcest data.
  const omdb = Number(process.env.OMDB_HOURLY_BUDGET) || 0;
  if (omdb > 0) out.stats = await loadPastStats(omdb, started + 160_000).catch((e) => ({ error: String(e) }));

  out.credits = await loadPopularCredits(4000, started + (omdb > 0 ? 245_000 : 200_000)).catch((e) => ({ error: String(e) }));

  const thisYear = new Date().getUTCFullYear();
  const years = Array.from({ length: thisYear - 1930 + 1 }, (_, i) => thisYear - i);
  const year = years[Math.floor(Date.now() / 3_600_000) % years.length];
  if (Date.now() < started + 260_000) out.catalog = await backfillYear(year).catch((e) => ({ year, error: String(e) }));

  return NextResponse.json({ ok: true, seconds: Math.round((Date.now() - started) / 1000), ...out });
}
