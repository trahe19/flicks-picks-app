import { NextResponse } from "next/server";
import { scoreMonth } from "@/services/scoring.service";
import { getSeasonYear } from "@/utils/season";

/**
 * Monthly scoring job. Vercel Cron calls this on the 1st of each month
 * (see vercel.json) to score the month that just ended.
 *
 * Auth: Vercel sends `Authorization: Bearer <CRON_SECRET>`.
 * Manual re-run: GET /api/cron/score-matchups?season=2026&month=5 with the same header.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const monthParam = url.searchParams.get("month");
  const seasonParam = url.searchParams.get("season");

  let month: number;
  let season: number;
  if (monthParam && seasonParam) {
    month = Number(monthParam);
    season = Number(seasonParam);
    if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(season)) {
      return NextResponse.json({ error: "Invalid month or season" }, { status: 400 });
    }
  } else {
    // Default: the previous calendar month (UTC)
    const now = new Date();
    const prev = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    month = prev.getUTCMonth() + 1;
    season = getSeasonYear(new Date(prev.getUTCFullYear(), prev.getUTCMonth(), 15));
  }

  try {
    const result = await scoreMonth(season, month);
    return NextResponse.json({ season, month, ...result });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Scoring failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
