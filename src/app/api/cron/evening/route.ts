import { NextResponse } from "next/server";
import { runEveningNudges } from "@/services/notifications.service";

/**
 * Evening job (see vercel.json): nudges, opening weekends, and a second daily pass at filling in
 * movie data (cast and directors from TMDB, then box office and reviews with what's left of the
 * day's OMDb lookups).
 */
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const started = Date.now();
  try {
    // Box Office Calls: Monday's opening-weekend numbers, so calls score the same day.
    const { syncOpeningWeekends } = await import("@/services/predictions.service");
    const openings = await syncOpeningWeekends().catch((e) => ({ error: String(e) }));
    const nudges = await runEveningNudges();
    const { loadPopularCredits, loadPastStats } = await import("@/services/catalog.service");
    const credits = await loadPopularCredits(1500, started + 170_000).catch(() => null);
    // The morning job spends most of the free OMDb allowance; this uses part of the rest.
    const stats = await loadPastStats(Number(process.env.OMDB_EVENING_BUDGET) || 250, started + 270_000).catch(() => null);
    return NextResponse.json({ ...nudges, openings, credits, stats });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Job failed" }, { status: 500 });
  }
}
