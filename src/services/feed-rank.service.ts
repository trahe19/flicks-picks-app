/**
 * Lobby quality ranking ("Top"), the Substack/TikTok idea: effort and real reactions rise,
 * friends come first, nothing stale or repetitive, and "less like this" is respected.
 * Wraps getLobbyFeed (which stays newest-first) instead of changing it. SERVER-ONLY.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { getLobbyFeed, LOBBY_PAGE, type FeedEntry } from "@/services/lobby.service";

const db = () => createAdminClient() as unknown as SupabaseClient;

export interface FeedHides {
  authors: Set<string>;
  games: Set<string>;
}

/** What this viewer asked to see less of (empty if the table isn't there yet). */
export async function getFeedHides(viewerId: string): Promise<FeedHides> {
  const hides: FeedHides = { authors: new Set(), games: new Set() };
  try {
    const { data } = await db().from("feed_hides").select("kind, target").eq("user_id", viewerId).limit(500);
    for (const h of (data ?? []) as { kind: string; target: string }[]) (h.kind === "author" ? hides.authors : hides.games).add(h.target);
  } catch {
    /* table not migrated yet */
  }
  return hides;
}

export function applyHides(entries: FeedEntry[], hides: FeedHides): FeedEntry[] {
  return entries.filter((e) => !hides.authors.has(e.user.id) && !(e.kind === "arcade" && hides.games.has(e.game)) && !(e.kind === "rating" && hides.games.has("rating")));
}

/** How much effort went into a post: long reviews and made things beat auto-posted scores. */
export function effort(e: FeedEntry): number {
  if (e.kind === "rating") {
    const len = (e.review ?? "").trim().length;
    return len >= 280 ? 1 : len >= 80 ? 0.6 : len > 0 ? 0.25 : 0;
  }
  const made = e.game === "edit" || e.game === "list" || e.game === "clip" || e.game === "recast";
  return (made ? 0.55 : 0.1) + ((e.caption ?? "").trim().length >= 20 ? 0.3 : 0);
}

/** Substack-style: a review long enough to read as a piece gets the big card. */
export const isLongRead = (e: FeedEntry) => e.kind === "rating" && (e.review ?? "").trim().length >= 280;

function score(e: FeedEntry, friends: Set<string>, now: number): number {
  const hours = Math.max(0, (now - new Date(e.at).getTime()) / 3_600_000);
  const fresh = Math.pow(0.5, hours / 48); // half-life of two days
  const s = e.social;
  const social = Math.log1p(Math.max(0, s.likes + 2 * s.comments - s.dislikes)) / 2;
  const friend = friends.has(e.user.id) ? 0.8 : 0;
  return fresh * (0.4 + effort(e) + social + friend);
}

/**
 * "Top" feed for one page: ranks the last ~3 pages of posts, then keeps it varied
 * (at most 2 posts per person per page).
 */
export async function getTopLobbyFeed(viewerId: string, page: number): Promise<FeedEntry[]> {
  const [hides, follows] = await Promise.all([getFeedHides(viewerId), db().from("follows").select("followee_id").eq("follower_id", viewerId)]);
  const friends = new Set(((follows.data ?? []) as { followee_id: string }[]).map((f) => f.followee_id));
  // Pull a wider window than one page so there's something to rank.
  const pool: FeedEntry[] = [];
  let before: string | undefined;
  for (let i = 0; i < 3; i++) {
    const batch = await getLobbyFeed(viewerId, "everyone", before);
    pool.push(...batch);
    if (batch.length < LOBBY_PAGE) break;
    before = batch[batch.length - 1].at;
  }
  const now = Date.now();
  const ranked = applyHides(pool, hides)
    .map((e) => ({ e, s: score(e, friends, now) }))
    .sort((a, b) => b.s - a.s);

  const perAuthor = new Map<string, number>();
  const varied: FeedEntry[] = [];
  const overflow: FeedEntry[] = [];
  for (const { e } of ranked) {
    const n = perAuthor.get(e.user.id) ?? 0;
    if (n >= 2) overflow.push(e);
    else {
      perAuthor.set(e.user.id, n + 1);
      varied.push(e);
    }
  }
  const all = [...varied, ...overflow];
  return all.slice(page * LOBBY_PAGE, (page + 1) * LOBBY_PAGE);
}

/** Save a "less like this" for the viewer. */
export async function hideInFeed(viewerId: string, kind: "author" | "game", target: string): Promise<void> {
  if (target === viewerId) return;
  const { error } = await db().from("feed_hides").upsert({ user_id: viewerId, kind, target: target.slice(0, 64) }, { onConflict: "user_id,kind,target", ignoreDuplicates: true });
  if (error) throw new Error("Couldn't save that yet. Try again later.");
}
