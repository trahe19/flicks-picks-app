import { NextResponse } from "next/server";
import { runDailyJob } from "@/services/jobs.service";
import { loadPastStats } from "@/services/catalog.service";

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
    // Then fill in past years' scores with what's left of today's free movie-data budget
    // (about 400 lookups, leaving room for the game's own refresh), until ~4.5 minutes in.
    const past = await loadPastStats(600, started + 270_000).catch(() => null);
    return NextResponse.json({ ...result, past });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Job failed" }, { status: 500 });
  }
}
