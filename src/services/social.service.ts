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

// Ratings and shared Arcade results ("posts") both take likes and comments. Same id space
// (UUIDs), different tables; `target()` works out which one an id is.
type Kind = "rating" | "post";
const TABLES: Record<Kind, { reactions: string; comments: string; fk: string }> = {
  rating: { reactions: "rating_reactions", comments: "rating_comments", fk: "rating_id" },
  post: { reactions: "post_reactions", comments: "post_comments", fk: "post_id" },
};
// The post tables aren't in the generated types, so these go through an untyped handle.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const raw = (admin: Admin) => admin as unknown as { from: (t: string) => any };

interface Target {
  kind: Kind;
  id: string;
  ownerId: string;
  /** "your rating of Dune" / "your Movie Quiz score" */
  what: string;
  href: string;
}

/** What a notification calls each kind of post: "liked your Movie Grid", "commented on your list". */
const POST_LABEL: Record<string, string> = {
  clip: "clip",
  edit: "edit",
  recast: "recast",
  list: "list",
  quiz_daily: "Movie Quiz score",
  goat_daily: "GOAT team",
  monthly_practice: "Monthly Challenge lineup",
  frames_daily: "Frame by Frame result",
  grid_daily: "Movie Grid",
  hilo_daily: "Higher or Lower streak",
  box_office: "box office calls",
  oscar_ballot: "Oscar ballot",
};

async function target(id: string, admin: Admin): Promise<Target | null> {
  const { data: r } = await admin.from("ratings").select("id, user_id, movies(title)").eq("id", id).maybeSingle();
  if (r) {
    const t = (r as unknown as { movies: { title: string } | null }).movies?.title ?? "a movie";
    return { kind: "rating", id, ownerId: r.user_id, what: `rating of ${t}`, href: `/r/${id}` };
  }
  const { data: p } = await raw(admin).from("lobby_posts").select("id, user_id, headline, game").eq("id", id).maybeSingle();
  if (p) {
    const title = String(p.headline ?? "").trim();
    // Lists by name ("your list Horror starter pack"), everything else by kind.
    const what = p.game === "list" && title ? `list ${title.length > 40 ? `${title.slice(0, 40)}…` : title}` : (POST_LABEL[p.game as string] ?? "post");
    return { kind: "post", id, ownerId: p.user_id, what, href: `/r/${id}` };
  }
  return null;
}

async function visibleTarget(id: string, viewerId: string | null, admin: Admin): Promise<Target> {
  const t = await target(id, admin);
  if (!t) throw new Error("That post is gone.");
  if (!(await visibleRaters(viewerId, [t.ownerId], admin)).has(t.ownerId)) throw new Error("This profile is private.");
  return t;
}

/** Like/dislike/comment counts for a batch of ratings or posts, plus the viewer's own reaction. */
export async function getRatingSocial(ratingIds: string[], viewerId: string | null): Promise<Map<string, RatingSocial>> {
  const map = new Map<string, RatingSocial>();
  const ids = [...new Set(ratingIds)];
  if (!ids.length) return map;
  const admin = createAdminClient();
  const get = (id: string) => map.get(id) ?? (map.set(id, { ...EMPTY }), map.get(id)!);
  // Ratings and Lobby posts keep likes in different tables; all four reads go at once.
  const kinds = ["rating", "post"] as const;
  const loaded = await Promise.all(
    kinds.map((kind) => {
      const T = TABLES[kind];
      return Promise.all([
        raw(admin).from(T.reactions).select(`${T.fk}, user_id, value`).in(T.fk, ids).limit(10000),
        raw(admin).from(T.comments).select(T.fk).in(T.fk, ids).limit(10000),
      ]);
    }),
  );
  for (const [n, kind] of kinds.entries()) {
    const T = TABLES[kind];
    const [{ data: reactions }, { data: comments }] = loaded[n];
    for (const r of (reactions ?? []) as Array<Record<string, string | number>>) {
      const s = get(String(r[T.fk]));
      if (Number(r.value) > 0) s.likes++;
      else s.dislikes++;
      if (r.user_id === viewerId) s.mine = Number(r.value) > 0 ? 1 : -1;
    }
    for (const c of (comments ?? []) as Array<Record<string, string>>) get(c[T.fk]).comments++;
  }
  for (const id of ids) get(id);
  return map;
}

async function nameOf(userId: string, admin: Admin): Promise<string> {
  const { data } = await admin.from("profiles").select("display_name").eq("id", userId).maybeSingle();
  return data?.display_name ?? "Someone";
}

/** value 1 = like, -1 = dislike, 0 = clear. */
export async function reactToRating(viewerId: string, ratingId: string, value: 1 | -1 | 0): Promise<RatingSocial> {
  const admin = createAdminClient();
  const t = await visibleTarget(ratingId, viewerId, admin);
  const T = TABLES[t.kind];
  if (value === 0) {
    await raw(admin).from(T.reactions).delete().eq(T.fk, ratingId).eq("user_id", viewerId);
  } else {
    const { error } = await raw(admin).from(T.reactions).upsert({ [T.fk]: ratingId, user_id: viewerId, value }, { onConflict: `${T.fk},user_id` });
    if (error) throw new Error(error.message);
    if (value === 1 && t.ownerId !== viewerId) {
      await notify({
        userId: t.ownerId,
        kind: "rating_like",
        title: `${await nameOf(viewerId, admin)} liked your ${t.what}`,
        href: t.href,
        dedupeKey: `like:${ratingId}:${viewerId}`,
      }, admin);
    }
  }
  return (await getRatingSocial([ratingId], viewerId)).get(ratingId)!;
}

export async function getComments(ratingId: string, viewerId: string | null): Promise<RatingComment[]> {
  const admin = createAdminClient();
  const t = await visibleTarget(ratingId, viewerId, admin).catch(() => null);
  if (!t) return [];
  const T = TABLES[t.kind];
  const { data } = await raw(admin)
    .from(T.comments)
    .select("id, user_id, body, created_at, profiles(display_name, avatar_url)")
    .eq(T.fk, ratingId)
    .order("created_at")
    .limit(200);
  type C = { id: string; user_id: string; body: string; created_at: string; profiles: { display_name: string; avatar_url: string | null } | null };
  return ((data ?? []) as C[]).map((c) => ({
    id: c.id,
    user_id: c.user_id,
    name: c.profiles?.display_name ?? "Critic",
    avatar_url: c.profiles?.avatar_url ?? null,
    body: c.body,
    at: c.created_at,
    canDelete: c.user_id === viewerId || t.ownerId === viewerId,
  }));
}

export async function addComment(viewerId: string, ratingId: string, body: string): Promise<void> {
  const text = body.trim().slice(0, 500);
  if (!text) throw new Error("Write something first.");
  const admin = createAdminClient();
  const t = await visibleTarget(ratingId, viewerId, admin);
  const T = TABLES[t.kind];
  const { error } = await raw(admin).from(T.comments).insert({ [T.fk]: ratingId, user_id: viewerId, body: text });
  if (error) throw new Error(error.message);
  // The owner, plus everyone else already in the thread.
  const who = await nameOf(viewerId, admin);
  const { data: thread } = await raw(admin).from(T.comments).select("user_id").eq(T.fk, ratingId);
  const others = [...new Set(((thread ?? []) as Array<{ user_id: string }>).map((x) => x.user_id))].filter((u) => u !== viewerId && u !== t.ownerId);
  await notify([
    ...(t.ownerId !== viewerId ? [{ userId: t.ownerId, kind: "rating_comment", title: `${who} commented on your ${t.what}`, body: text.slice(0, 140), href: t.href }] : []),
    ...others.map((u) => ({ userId: u, kind: "rating_reply", title: `${who} also commented on a post you commented on`, body: text.slice(0, 140), href: t.href })),
  ], admin);
}

/** Your own comment, or any comment on your post. */
export async function deleteComment(viewerId: string, commentId: string): Promise<void> {
  const admin = createAdminClient();
  for (const kind of ["rating", "post"] as const) {
    const T = TABLES[kind];
    const { data: c } = await raw(admin).from(T.comments).select(`id, user_id, ${T.fk}`).eq("id", commentId).maybeSingle();
    if (!c) continue;
    const t = await target(c[T.fk], admin);
    if (c.user_id !== viewerId && t?.ownerId !== viewerId) throw new Error("You can't delete that.");
    await raw(admin).from(T.comments).delete().eq("id", commentId);
    return;
  }
}
