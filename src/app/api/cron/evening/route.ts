import { NextResponse } from "next/server";
import { runEveningNudges } from "@/services/notifications.service";

/** Evening nudges (see vercel.json): daily quiz reminder and "what's new" notes. */
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    // Box Office Calls: Monday's opening-weekend numbers, so calls score the same day.
    const { syncOpeningWeekends } = await import("@/services/predictions.service");
    const openings = await syncOpeningWeekends().catch((e) => ({ error: String(e) }));
    return NextResponse.json({ ...(await runEveningNudges()), openings });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Job failed" }, { status: 500 });
  }
}
