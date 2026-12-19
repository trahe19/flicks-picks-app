/**
 * Loads each season movie's top-billed cast and directors from TMDB into
 * people + movie_credits. SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { getMovieDetails, type TmdbMovieDetails } from "@/lib/tmdb/client";
import { mapLimit } from "@/utils/async";
import { seasonWindow } from "@/utils/season";

/** How deep in the billing we store (only the top 2 score; #3 kept for display). */
const STORE_CAST = 3;
const CREDITS_BATCH = 200;
const PROFILE_BASE = "https://image.tmdb.org/t/p/w185";

type Admin = ReturnType<typeof createAdminClient>;

/** Saves credits from already-fetched TMDB details (no extra API call). */
export async function saveCredits(admin: Admin, movieId: string, d: TmdbMovieDetails): Promise<void> {
  if (!d.credits) return;
  const cast = d.credits.cast.filter((c) => c.order < STORE_CAST);
  const directors = d.credits.crew.filter((c) => c.job === "Director");
  const people = [...cast, ...directors];
  if (people.length) {
    await admin.from("people").upsert(
      [...new Map(people.map((p) => [p.id, p])).values()].map((p) => ({
        tmdb_id: p.id,
        name: p.name,
        profile_url: p.profile_path ? `${PROFILE_BASE}${p.profile_path}` : null,
        popularity: Math.round((p.popularity ?? 0) * 100) / 100,
        updated_at: new Date().toISOString(),
      })),
      { onConflict: "tmdb_id" }
    );
    const { data: rows } = await admin.from("people").select("id, tmdb_id").in("tmdb_id", people.map((p) => p.id));
    const idOf = new Map((rows ?? []).map((r) => [r.tmdb_id, r.id]));
    await admin.from("movie_credits").delete().eq("movie_id", movieId);
    const credits = [
      ...cast.map((c) => ({ movie_id: movieId, person_id: idOf.get(c.id)!, role: "actor" as const, billing: c.order })),
      ...directors.map((c) => ({ movie_id: movieId, person_id: idOf.get(c.id)!, role: "director" as const, billing: 0 })),
    ].filter((c) => c.person_id);
    const unique = [...new Map(credits.map((c) => [`${c.person_id}:${c.role}`, c])).values()];
    if (unique.length) await admin.from("movie_credits").insert(unique);
  }
  await admin.from("movies").update({ credits_checked_at: new Date().toISOString() }).eq("id", movieId);
}

/** Fills credits for season movies that don't have them yet (most anticipated first). */
export async function syncSeasonCredits(
  seasonYear: number,
  window?: { from: string; to: string }
): Promise<{ filled: number; errors: string[] }> {
  const admin = createAdminClient();
  const { from, to } = window ?? seasonWindow(seasonYear);
  const { data: missing } = await admin
    .from("movies")
    .select("id, tmdb_id")
    .not("tmdb_id", "is", null)
    .is("credits_checked_at", null)
    .gte("release_date", from)
    .lte("release_date", to)
    .order("popularity", { ascending: false })
    .limit(CREDITS_BATCH);
  const { results, errors } = await mapLimit(missing ?? [], 6, async (m) => {
    const d = await getMovieDetails(m.tmdb_id as number);
    await saveCredits(admin, m.id, d);
    return true;
  });
  return { filled: results.length, errors: errors.map((e) => `credits ${e.item.tmdb_id}: ${e.error}`) };
}
