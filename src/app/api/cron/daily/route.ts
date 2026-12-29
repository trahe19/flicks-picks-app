import { NextResponse } from "next/server";
import { runDailyJob } from "@/services/jobs.service";
import { runWeeklyRecap } from "@/services/weekly-recap.service";
import { loadPastStats, loadPopularCredits } from "@/services/catalog.service";
import { importAllCareers, loadAllCareerStats } from "@/services/talent-career.service";
import { hitRemixes } from "@/services/clip.service";

/**
 * Daily job (see vercel.json). Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`.
 * Add ?catalog=1 to force a full movie-catalog sync.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const forceCatalog = new URL(request.url).searchParams.get("catalog") === "1";
  const started = Date.now();
  try {
    const result = await runDailyJob({ forceCatalog });
    // Mondays: save each team's points and send the week's recap (no-op other days).
    const recap = await runWeeklyRecap().catch(() => null);
    // Daily movie-data lookups to spend (raise OMDB_DAILY_BUDGET on a paid OMDb plan).
    const budget = Number(process.env.OMDB_DAILY_BUDGET) || 600;
    // Actors' and directors' whole filmographies (TMDB only), then their movies' stats first, so
    // career rankings fill in person by person; what's left goes to popular and past movies.
    // Studio music: refresh remixes of today's hits and edit classics (many lookups, cached).
    await Promise.all([hitRemixes("charts"), hitRemixes("classics")]).catch(() => null);
    const careers = await importAllCareers(started + 150_000).catch(() => null);
    const careerStats = await loadAllCareerStats(Math.round(budget * 0.85), started + 230_000).catch(() => null);
    const past = await loadPastStats(budget - (careerStats?.loaded ?? 0), started + 260_000).catch(() => null);
    // Whatever time is left: cast and directors (TMDB, no daily cap).
    const credits = await loadPopularCredits(1000, started + 285_000).catch(() => null);
    return NextResponse.json({ ...result, recap, careers, careerStats, past, credits });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Job failed" }, { status: 500 });
  }
}
