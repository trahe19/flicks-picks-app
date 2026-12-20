import { createAdminClient } from "@/lib/supabase/admin";
import { USE_MOCK_SUPPORTING_DATA } from "@/lib/flags";

/**
 * How everyone rated a movie, bucketed 1–10 (a 7.4 counts in the 7 bucket).
 * Bots never count. Returns 10 counts, index 0 = "1".
 */
export async function getRatingDistribution(movieId: string): Promise<number[]> {
  const buckets = Array(10).fill(0) as number[];
  if (USE_MOCK_SUPPORTING_DATA || !process.env.SUPABASE_SERVICE_ROLE_KEY) return buckets;
  const { data } = await createAdminClient()
    .from("ratings")
    .select("score, profiles!inner(is_bot)")
    .eq("movie_id", movieId)
    .eq("role", "movie")
    .eq("profiles.is_bot", false);
  for (const r of data ?? []) {
    const b = Math.min(10, Math.max(1, Math.floor(Number(r.score))));
    buckets[b - 1]++;
  }
  return buckets;
}
