/** Cinematic streak: record today's visit, read the run. SERVER-ONLY. */
import { createAdminClient } from "@/lib/supabase/admin";
import { easternDay } from "@/utils/streak";
import { computeStreak } from "@/utils/visit-streak";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => createAdminClient() as unknown as { from: (t: string) => any };

/** Mark today as visited (once per Eastern day; repeats do nothing). */
export async function recordVisit(userId: string): Promise<void> {
  await db().from("visit_days").upsert({ user_id: userId, day: easternDay() }, { onConflict: "user_id,day", ignoreDuplicates: true });
}

export async function getVisitStreak(userId: string): Promise<{ current: number; best: number }> {
  try {
    const { data } = await db().from("visit_days").select("day").eq("user_id", userId).order("day", { ascending: false }).limit(400);
    return computeStreak(((data ?? []) as { day: string }[]).map((d) => d.day), easternDay());
  } catch {
    return { current: 1, best: 1 };
  }
}
