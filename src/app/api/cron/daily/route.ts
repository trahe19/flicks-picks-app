import { NextResponse } from "next/server";
import { runDailyJob } from "@/services/jobs.service";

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
  try {
    const result = await runDailyJob({ forceCatalog });
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Job failed" }, { status: 500 });
  }
}
