import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { USE_MOCK_SUPPORTING_DATA } from "@/lib/flags";
import { getPersonMovieCredits, tmdbPosterUrl, type TmdbPersonMovieCredit } from "@/lib/tmdb/client";

/**
 * Following actors and directors (talent_follows, keyed by TMDB person id).
 * Server-only: writes use the service role after the action has checked who's
 * signed in, so RLS (own rows only) is enforced in code here too.
 * If the migration hasn't been applied yet, reads return empty instead of throwing.
 */

export interface FollowedTalent {
  tmdbId: number;
  name: string;
  profileUrl: string | null;
  role: "actor" | "director";
}

export interface FollowFeedItem {
  tmdbId: number;
  title: string;
  date: string | null; // YYYY-MM-DD, null = date not set yet
  posterUrl: string | null;
  href: string;
  /** Who you follow is in it, and as what ("Lead", "Director"…). */
  people: { tmdbId: number; name: string; as: string }[];
}

const canQuery = () => !USE_MOCK_SUPPORTING_DATA && !!process.env.SUPABASE_SERVICE_ROLE_KEY;
// The table isn't in the generated Database types yet.
const db = () => createAdminClient() as unknown as SupabaseClient;

export async function followTalent(userId: string, t: FollowedTalent): Promise<void> {
  const { error } = await db()
    .from("talent_follows")
    .upsert(
      { user_id: userId, tmdb_person_id: t.tmdbId, name: t.name.slice(0, 200), profile_url: t.profileUrl, role: t.role },
      { onConflict: "user_id,tmdb_person_id" },
    );
  if (error) throw new Error("Couldn't follow right now. Try again in a bit.");
}

export async function unfollowTalent(userId: string, tmdbId: number): Promise<void> {
  const { error } = await db().from("talent_follows").delete().eq("user_id", userId).eq("tmdb_person_id", tmdbId);
  if (error) throw new Error("Couldn't unfollow right now.");
}

export async function isFollowingTalent(userId: string | null, tmdbId: number | null): Promise<boolean> {
  if (!userId || !tmdbId || !canQuery()) return false;
  const { data } = await db().from("talent_follows").select("tmdb_person_id").eq("user_id", userId).eq("tmdb_person_id", tmdbId).maybeSingle();
  return !!data;
}

export async function getFollowerCount(tmdbId: number | null): Promise<number> {
  if (!tmdbId || !canQuery()) return 0;
  const { count } = await db().from("talent_follows").select("user_id", { count: "exact", head: true }).eq("tmdb_person_id", tmdbId);
  return count ?? 0;
}

export async function getFollowedTalent(userId: string): Promise<FollowedTalent[]> {
  if (!canQuery()) return [];
  const { data, error } = await db()
    .from("talent_follows")
    .select("tmdb_person_id, name, profile_url, role")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) return [];
  return (data ?? []).map((r) => ({ tmdbId: r.tmdb_person_id, name: r.name, profileUrl: r.profile_url, role: r.role }));
}

function asWord(c: TmdbPersonMovieCredit): string {
  if (c.job) return c.job;
  if (c.order === 0) return "Lead";
  if (c.order !== undefined && c.order <= 3) return "Co-lead";
  return c.character ? `as ${c.character}` : "Cast";
}

/** Everything coming up from the people you follow, soonest first, one row per movie. */
export async function getFollowFeed(followed: FollowedTalent[]): Promise<FollowFeedItem[]> {
  const today = new Date().toISOString().slice(0, 10);
  const byMovie = new Map<number, FollowFeedItem>();
  await Promise.all(
    followed.slice(0, 60).map(async (p) => {
      try {
        const { cast, crew } = await getPersonMovieCredits(p.tmdbId);
        const credits = [...cast, ...crew.filter((c) => c.job === "Director" || c.job === "Screenplay" || c.job === "Writer")];
        for (const c of credits) {
          if (c.release_date && c.release_date <= today) continue;
          // Skip rumors: undated movies nobody's watching yet.
          if (!c.release_date && c.popularity < 3) continue;
          const item = byMovie.get(c.id) ?? {
            tmdbId: c.id,
            title: c.title,
            date: c.release_date || null,
            posterUrl: c.poster_path ? tmdbPosterUrl(c.poster_path, "w342") : null,
            href: `/film/${c.id}`,
            people: [],
          };
          if (!item.people.some((x) => x.tmdbId === p.tmdbId)) item.people.push({ tmdbId: p.tmdbId, name: p.name, as: asWord(c) });
          byMovie.set(c.id, item);
        }
      } catch {
        // One person's credits failing shouldn't blank the feed.
      }
    }),
  );
  return [...byMovie.values()].sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999")).slice(0, 80);
}
