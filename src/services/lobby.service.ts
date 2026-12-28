/**
 * The Lobby: FlicksPicks' social town square. A feed of rating "posts" (yours and
 * the people you follow, or everyone public), single-post pages and profile grids.
 * Privacy follows social.service (public profiles, or friends = mutual follows).
 * SERVER-ONLY.
 */
import { cachedSoundtracks, type Soundtrack } from "@/services/soundtrack.service";
import type { RecastData } from "@/services/recast.service";
import type { ClipData } from "@/services/clip.service";
import type { EditData } from "@/services/studio.service";
import { arcadeVisuals, type ArcadeVisual } from "@/services/arcade-cards.service";
import type { ListPostData } from "@/utils/templates";
import { createAdminClient } from "@/lib/supabase/admin";
import { visibleRaters, getRatingSocial, type RatingSocial } from "@/services/social.service";
import type { RatingRole } from "@/types/database";

export interface Post {
  kind: "rating";
  id: string;
  user: { id: string; name: string; avatar_url: string | null };
  role: RatingRole;
  person_name: string | null;
  person_photo: string | null;
  score: number;
  review: string | null;
  at: string;
  movie: { id: string; title: string; poster_url: string | null; backdrop_url: string | null; year: string | null };
  social: RatingSocial;
  /** For soundtrack ratings: the album and a 30-second preview, when we found one. */
  soundtrack?: Soundtrack | null;
}

const SELECT =
  "id, user_id, role, score, review, updated_at, profiles!ratings_user_id_fkey(display_name, avatar_url, is_bot), movies(id, title, poster_url, backdrop_url, release_date), people(name, profile_url)";

type Row = {
  id: string; user_id: string; role: RatingRole; score: number; review: string | null; updated_at: string;
  profiles: { display_name: string; avatar_url: string | null; is_bot: boolean | null } | null;
  movies: { id: string; title: string; poster_url: string | null; backdrop_url: string | null; release_date: string | null } | null;
  people: { name: string; profile_url: string | null } | null;
};

async function toPosts(rows: Row[], viewerId: string | null): Promise<Post[]> {
  const ok = rows.filter((r) => r.movies && !r.profiles?.is_bot);
  const stIds = ok.filter((r) => r.role === "soundtrack").map((r) => r.id);
  const [social, tracks, picked] = await Promise.all([
    getRatingSocial(ok.map((r) => r.id), viewerId),
    // (Never let a slow soundtrack lookup hold the whole feed up.)
    Promise.race([
      cachedSoundtracks([...new Set(ok.filter((r) => r.role === "soundtrack").map((r) => r.movies!.id))]).catch(() => new Map<string, Soundtrack>()),
      new Promise<Map<string, Soundtrack>>((res) => setTimeout(() => res(new Map()), 1200)),
    ]),
    // Which song each soundtrack post plays (read separately so a missing column can't break the feed).
    stIds.length
      ? createAdminClient()
          .from("ratings")
          .select("id, track" as never)
          .in("id", stIds)
          .then(({ data }) => new Map(((data ?? []) as unknown as Array<{ id: string; track: { name?: string; preview?: string } | null }>).map((x) => [x.id, x.track])))
          .then((m) => m, () => new Map<string, { name?: string; preview?: string } | null>())
      : Promise.resolve(new Map<string, { name?: string; preview?: string } | null>()),
  ]);
  return ok.map((r) => ({
    kind: "rating" as const,
    id: r.id,
    user: { id: r.user_id, name: r.profiles?.display_name ?? "Critic", avatar_url: r.profiles?.avatar_url ?? null },
    role: r.role,
    person_name: r.people?.name ?? null,
    person_photo: r.people?.profile_url ?? null,
    score: Number(r.score),
    review: r.review,
    at: r.updated_at,
    movie: {
      id: r.movies!.id,
      title: r.movies!.title,
      poster_url: r.movies!.poster_url,
      backdrop_url: r.movies!.backdrop_url,
      year: r.movies!.release_date?.slice(0, 4) ?? null,
    },
    social: social.get(r.id)!,
    soundtrack:
      r.role === "soundtrack"
        ? (() => {
            const base = tracks.get(r.movies!.id) ?? null;
            const song = picked.get(r.id);
            return base && song?.preview ? { ...base, preview_url: song.preview, track_name: song.name ?? base.track_name } : base;
          })()
        : undefined,
  }));
}

/** An Arcade result someone shared to the Lobby. */
export interface ArcadePost {
  kind: "arcade";
  id: string;
  user: { id: string; name: string; avatar_url: string | null };
  game: "quiz_daily" | "goat_daily" | "monthly_practice" | "recast" | "clip" | "edit" | "list";
  headline: string;
  detail: string | null;
  at: string;
  social: RatingSocial;
  /** What the poster wrote with it. */
  caption: string | null;
  /** Recasts: the movie and the swaps. */
  recast: RecastData | null;
  /** Clips: the video moment and the song. */
  clip: ClipData | null;
  /** Studio edits. */
  edit: EditData | null;
  /** Tier lists, top 10s and other template posts. */
  list: ListPostData | null;
  /** The picture: drafted team, quiz film strip or practice lineup (when saved). */
  visual: ArcadeVisual | null;
}

export type FeedEntry = Post | ArcadePost;

type ARow = { id: string; user_id: string; game: ArcadePost["game"]; round_key: string; headline: string; detail: string | null; created_at: string; profiles: { display_name: string; avatar_url: string | null } | null };
const ASELECT = "id, user_id, game, round_key, headline, detail, created_at, profiles!lobby_posts_user_id_fkey(display_name, avatar_url)";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const untyped = (a: ReturnType<typeof createAdminClient>) => a as unknown as { from: (t: string) => any };

async function toArcade(rows: ARow[], viewerId: string | null): Promise<ArcadePost[]> {
  const [social, visuals, extras] = await Promise.all([
    getRatingSocial(rows.map((r) => r.id), viewerId),
    Promise.race([
      arcadeVisuals(rows.filter((r) => r.game !== "recast" && r.game !== "clip" && r.game !== "edit" && r.game !== "list")).catch(() => new Map<string, ArcadeVisual>()),
      new Promise<Map<string, ArcadeVisual>>((res) => setTimeout(() => res(new Map()), 1500)),
    ]),
    // Captions and recast details live in newer columns; asked for separately so the feed still
    // loads if they aren't there yet.
    rows.length
      ? untyped(createAdminClient())
          .from("lobby_posts")
          .select("id, caption, data")
          .in("id", rows.map((r) => r.id))
          .then((res: { data: Array<{ id: string; caption: string | null; data: RecastData | null }> | null }) => new Map((res.data ?? []).map((x) => [x.id, x])))
      : Promise.resolve(new Map<string, { id: string; caption: string | null; data: RecastData | null }>()),
  ]);
  return rows.map((r) => ({
    kind: "arcade" as const,
    id: r.id,
    user: { id: r.user_id, name: r.profiles?.display_name ?? "Player", avatar_url: r.profiles?.avatar_url ?? null },
    game: r.game,
    headline: r.headline,
    detail: r.detail,
    at: r.created_at,
    social: social.get(r.id)!,
    visual: visuals.get(r.id) ?? null,
    caption: extras.get(r.id)?.caption ?? null,
    recast: r.game === "recast" ? (extras.get(r.id)?.data as RecastData | null) ?? null : null,
    clip: r.game === "clip" ? (extras.get(r.id)?.data as unknown as ClipData | null) ?? null : null,
    edit: r.game === "edit" ? (extras.get(r.id)?.data as unknown as EditData | null) ?? null : null,
    list: r.game === "list" ? (extras.get(r.id)?.data as unknown as ListPostData | null) ?? null : null,
  }));
}

export async function getArcadePost(id: string, viewerId: string | null): Promise<ArcadePost | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const admin = createAdminClient();
  const { data } = await untyped(admin).from("lobby_posts").select(ASELECT).eq("id", id).maybeSingle();
  const row = data as ARow | null;
  if (!row || !(await visibleRaters(viewerId, [row.user_id], admin)).has(row.user_id)) return null;
  return (await toArcade([row], viewerId))[0];
}

export const LOBBY_PAGE = 20;

/**
 * Following: you + the people you follow (private ones only if you're friends).
 * Everyone: every public profile, plus your friends. Newest first; `before` pages back.
 */
export async function getLobbyFeed(viewerId: string, mode: "following" | "everyone", before?: string): Promise<FeedEntry[]> {
  const admin = createAdminClient();
  // Temporary: step timings in the server logs, to find what still slows the Lobby.
  const t0 = Date.now();
  const lap: string[] = [];
  const mark = (k: string) => lap.push(`${k}=${Date.now() - t0}`);
  // Only ratings their owners chose to post.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let q = (admin.from("ratings").select(SELECT) as any).eq("in_feed", true).order("updated_at", { ascending: false }).limit(LOBBY_PAGE + 10);
  let aq = untyped(admin).from("lobby_posts").select(ASELECT).order("created_at", { ascending: false }).limit(LOBBY_PAGE);
  if (before) {
    q = q.lt("updated_at", before);
    aq = aq.lt("created_at", before);
  }
  if (mode === "following") {
    const { data: f } = await admin.from("follows").select("followee_id").eq("follower_id", viewerId);
    const ids = [...(await visibleRaters(viewerId, (f ?? []).map((x) => x.followee_id), admin)), viewerId];
    q = q.in("user_id", ids);
    aq = aq.in("user_id", ids);
  }
  mark("pre");
  const [{ data }, { data: adata }] = await Promise.all([q, aq]);
  mark("rows");
  let rows = (data ?? []) as unknown as Row[];
  let arows = (adata ?? []) as ARow[];
  if (mode === "everyone") {
    const visible = await visibleRaters(viewerId, [...rows.map((r) => r.user_id), ...arows.map((r) => r.user_id)], admin);
    rows = rows.filter((r) => visible.has(r.user_id));
    arows = arows.filter((r) => visible.has(r.user_id));
  }
  mark("visible");
  // Ratings and Lobby posts are filled in at the same time.
  const [posts, arcade] = await Promise.all([
    toPosts(rows, viewerId).finally(() => mark("posts")),
    toArcade(arows, viewerId).finally(() => mark("arcade")),
  ]);
  console.log(`[lobby-timing] ${mode} ${lap.join(" ")}`);
  const merged: FeedEntry[] = [...posts, ...arcade];
  return merged.sort((a, b) => b.at.localeCompare(a.at)).slice(0, LOBBY_PAGE);
}

/** One post, if the viewer can see it. */
export async function getPost(ratingId: string, viewerId: string | null): Promise<Post | null> {
  if (!/^[0-9a-f-]{36}$/.test(ratingId)) return null;
  const admin = createAdminClient();
  const { data } = await admin.from("ratings").select(SELECT).eq("id", ratingId).maybeSingle();
  const row = data as unknown as Row | null;
  if (!row || !(await visibleRaters(viewerId, [row.user_id], admin)).has(row.user_id)) return null;
  return (await toPosts([row], viewerId))[0] ?? null;
}

/** A profile's movie posts for the Posts grid, newest first. */
export async function getProfilePosts(userId: string, viewerId: string | null, limit = 120): Promise<Post[]> {
  const { data } = await createAdminClient()
    .from("ratings")
    .select(SELECT)
    .eq("user_id", userId)
    .eq("role", "movie")
    .order("created_at", { ascending: false })
    .limit(limit);
  return toPosts((data ?? []) as unknown as Row[], viewerId);
}

/** A profile's Lobby posts (clips, Studio edits, recasts, Arcade results) for the Posts grid, newest first. */
export async function getProfileLobbyPosts(userId: string, viewerId: string | null, limit = 90): Promise<ArcadePost[]> {
  const { data } = await untyped(createAdminClient()).from("lobby_posts").select(ASELECT).eq("user_id", userId).order("created_at", { ascending: false }).limit(limit);
  return toArcade((data ?? []) as ARow[], viewerId);
}
