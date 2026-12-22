/**
 * The social layer on ratings: who can see whose ratings (public profiles, or
 * friends = people who follow each other), likes/dislikes and comments.
 * SERVER-ONLY: everything goes through the service role after access checks.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { notify } from "@/services/notifications.service";

type Admin = ReturnType<typeof createAdminClient>;

export interface RatingSocial {
  likes: number;
  dislikes: number;
  comments: number;
  mine: 1 | -1 | 0;
}

export interface RatingComment {
  id: string;
  user_id: string;
  name: string;
  avatar_url: string | null;
  body: string;
  at: string;
  canDelete: boolean;
}

const EMPTY: RatingSocial = { likes: 0, dislikes: 0, comments: 0, mine: 0 };

/** Of these people, the ones whose ratings the viewer can see. */
export async function visibleRaters(viewerId: string | null, ids: string[], admin: Admin = createAdminClient()): Promise<Set<string>> {
  const uniq = [...new Set(ids)];
  if (!uniq.length) return new Set();
  const { data: profiles } = await admin.from("profiles").select("id, is_public").in("id", uniq);
  const out = new Set<string>();
  const priv: string[] = [];
  for (const p of profiles ?? []) {
    if (p.id === viewerId || p.is_public !== false) out.add(p.id);
    else priv.push(p.id);
  }
  if (viewerId && priv.length) {
    const [{ data: iFollow }, { data: followMe }] = await Promise.all([
      admin.from("follows").select("followee_id").eq("follower_id", viewerId).in("followee_id", priv),
      admin.from("follows").select("follower_id").eq("followee_id", viewerId).in("follower_id", priv),
    ]);
    const a = new Set((iFollow ?? []).map((f) => f.followee_id));
    for (const f of followMe ?? []) if (a.has(f.follower_id)) out.add(f.follower_id);
  }
  return out;
}

export async function canSeeRatings(ownerId: string, viewerId: string | null): Promise<boolean> {
  return (await visibleRaters(viewerId, [ownerId])).has(ownerId);
}

export async function areFriends(a: string, b: string): Promise<boolean> {
  const { count } = await createAdminClient()
    .from("follows")
    .select("follower_id", { count: "exact", head: true })
    .or(`and(follower_id.eq.${a},followee_id.eq.${b}),and(follower_id.eq.${b},followee_id.eq.${a})`);
  return (count ?? 0) === 2;
}

/** Like/dislike/comment counts for a batch of ratings, plus the viewer's own reaction. */
export async function getRatingSocial(ratingIds: string[], viewerId: string | null): Promise<Map<string, RatingSocial>> {
  const map = new Map<string, RatingSocial>();
  const ids = [...new Set(ratingIds)];
  if (!ids.length) return map;
  const admin = createAdminClient();
  const [{ data: reactions }, { data: comments }] = await Promise.all([
    admin.from("rating_reactions").select("rating_id, user_id, value").in("rating_id", ids).limit(10000),
    admin.from("rating_comments").select("rating_id").in("rating_id", ids).limit(10000),
  ]);
  const get = (id: string) => map.get(id) ?? (map.set(id, { ...EMPTY }), map.get(id)!);
  for (const r of reactions ?? []) {
    const s = get(r.rating_id);
    if (r.value > 0) s.likes++;
    else s.dislikes++;
    if (r.user_id === viewerId) s.mine = r.value > 0 ? 1 : -1;
  }
  for (const c of comments ?? []) get(c.rating_id).comments++;
  for (const id of ids) get(id);
  return map;
}

async function ratingFor(ratingId: string, viewerId: string, admin: Admin) {
  const { data: r } = await admin
    .from("ratings")
    .select("id, user_id, movie_id, role, movies(title)")
    .eq("id", ratingId)
    .maybeSingle();
  if (!r) throw new Error("That rating is gone.");
  if (!(await visibleRaters(viewerId, [r.user_id], admin)).has(r.user_id)) throw new Error("This profile is private.");
  return r as unknown as { id: string; user_id: string; movie_id: string; role: string; movies: { title: string } | null };
}

async function nameOf(userId: string, admin: Admin): Promise<string> {
  const { data } = await admin.from("profiles").select("display_name").eq("id", userId).maybeSingle();
  return data?.display_name ?? "Someone";
}

/** value 1 = like, -1 = dislike, 0 = clear. */
export async function reactToRating(viewerId: string, ratingId: string, value: 1 | -1 | 0): Promise<RatingSocial> {
  const admin = createAdminClient();
  const r = await ratingFor(ratingId, viewerId, admin);
  if (value === 0) {
    await admin.from("rating_reactions").delete().eq("rating_id", ratingId).eq("user_id", viewerId);
  } else {
    const { error } = await admin.from("rating_reactions").upsert({ rating_id: ratingId, user_id: viewerId, value }, { onConflict: "rating_id,user_id" });
    if (error) throw new Error(error.message);
    if (value === 1 && r.user_id !== viewerId) {
      await notify({
        userId: r.user_id,
        kind: "rating_like",
        title: `${await nameOf(viewerId, admin)} liked your rating of ${r.movies?.title ?? "a movie"}`,
        href: `/r/${ratingId}`,
        dedupeKey: `like:${ratingId}:${viewerId}`,
      }, admin);
    }
  }
  return (await getRatingSocial([ratingId], viewerId)).get(ratingId)!;
}

export async function getComments(ratingId: string, viewerId: string | null): Promise<RatingComment[]> {
  const admin = createAdminClient();
  const { data: r } = await admin.from("ratings").select("user_id").eq("id", ratingId).maybeSingle();
  if (!r || !(await visibleRaters(viewerId, [r.user_id], admin)).has(r.user_id)) return [];
  const { data } = await admin
    .from("rating_comments")
    .select("id, user_id, body, created_at, profiles(display_name, avatar_url)")
    .eq("rating_id", ratingId)
    .order("created_at")
    .limit(200);
  type C = { id: string; user_id: string; body: string; created_at: string; profiles: { display_name: string; avatar_url: string | null } | null };
  return ((data ?? []) as unknown as C[]).map((c) => ({
    id: c.id,
    user_id: c.user_id,
    name: c.profiles?.display_name ?? "Critic",
    avatar_url: c.profiles?.avatar_url ?? null,
    body: c.body,
    at: c.created_at,
    canDelete: c.user_id === viewerId || r.user_id === viewerId,
  }));
}

export async function addComment(viewerId: string, ratingId: string, body: string): Promise<void> {
  const text = body.trim().slice(0, 500);
  if (!text) throw new Error("Write something first.");
  const admin = createAdminClient();
  const r = await ratingFor(ratingId, viewerId, admin);
  const { error } = await admin.from("rating_comments").insert({ rating_id: ratingId, user_id: viewerId, body: text });
  if (error) throw new Error(error.message);
  // The rating's owner, plus everyone else already in the thread.
  const who = await nameOf(viewerId, admin);
  const title = r.movies?.title ?? "a movie";
  const { data: thread } = await admin.from("rating_comments").select("user_id").eq("rating_id", ratingId);
  const others = [...new Set((thread ?? []).map((t) => t.user_id))].filter((u) => u !== viewerId && u !== r.user_id);
  await notify([
    ...(r.user_id !== viewerId
      ? [{ userId: r.user_id, kind: "rating_comment", title: `${who} commented on your rating of ${title}`, body: text.slice(0, 140), href: `/r/${ratingId}` }]
      : []),
    ...others.map((u) => ({ userId: u, kind: "rating_reply", title: `${who} also commented on a rating of ${title}`, body: text.slice(0, 140), href: `/r/${ratingId}` })),
  ], admin);
}

/** Your own comment, or any comment on your rating. */
export async function deleteComment(viewerId: string, commentId: string): Promise<void> {
  const admin = createAdminClient();
  const { data: c } = await admin.from("rating_comments").select("id, user_id, ratings(user_id)").eq("id", commentId).maybeSingle();
  const row = c as unknown as { id: string; user_id: string; ratings: { user_id: string } | null } | null;
  if (!row) return;
  if (row.user_id !== viewerId && row.ratings?.user_id !== viewerId) throw new Error("You can't delete that.");
  await admin.from("rating_comments").delete().eq("id", commentId);
}
