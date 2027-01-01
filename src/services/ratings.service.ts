/**
 * Ratings (movies, and actors' / directors' work in a movie), follows, and the
 * site-wide FlicksPicks score. SERVER-ONLY: writes use the service role after
 * the caller's identity is checked by the action.
 */
import { REVIEW_MAX } from "@/utils/review-limit";
import { cleanSong } from "@/services/soundtrack.service";
import { createAdminClient } from "@/lib/supabase/admin";
import { userSearchFilter } from "@/utils/user-search";
import { getMovieDetails } from "@/lib/tmdb/client";
import { saveCredits } from "@/services/talent-catalog.service";
import { canRate, parseScore } from "@/utils/rating";
import { notify } from "@/services/notifications.service";
import { visibleRaters, getRatingSocial, type RatingSocial } from "@/services/social.service";
import type { RatingRole } from "@/types/database";

type Admin = ReturnType<typeof createAdminClient>;

export interface RatingInput {
  movieId: string;
  role: RatingRole;
  personId?: string | null;
  score: unknown;
  review?: string | null;
  /** Movie ratings only: true when you saw it before this year (kept out of Wrapped). */
  watchedEarlier?: boolean;
}

export interface ScoreStat {
  avg: number;
  count: number;
}

export interface CreditForRating {
  person_id: string;
  name: string;
  profile_url: string | null;
  role: "actor" | "director";
  billing: number;
  site: ScoreStat | null;
  mine: number | null;
}

export interface FriendRating {
  user_id: string;
  name: string;
  avatar_url: string | null;
  score: number;
  review: string | null;
  role: RatingRole;
  person_name: string | null;
}

export interface MovieRatingPanel {
  canRate: boolean;
  site: ScoreStat | null;
  mine: { score: number; review: string | null; watchedEarlier: boolean } | null;
  credits: CreditForRating[];
  friends: FriendRating[];
  /** Your soundtrack & score rating. */
  soundtrackMine: number | null;
}

// ── Writes ──────────────────────────────────────────────────────────────────

export async function saveRating(userId: string, input: RatingInput): Promise<{ posted: boolean }> {
  const admin = createAdminClient();
  const score = parseScore(input.score);
  if (score === null) throw new Error("Ratings go from 1.0 to 10.0.");
  const { data: movie } = await admin.from("movies").select("id, release_date").eq("id", input.movieId).maybeSingle();
  if (!movie) throw new Error("Movie not found.");
  if (!canRate(movie.release_date)) throw new Error("You can rate this once it's released.");
  const personId = input.role === "movie" || input.role === "soundtrack" ? null : input.personId ?? null;
  if (input.role === "actor" || input.role === "director") {
    if (!personId) throw new Error("Pick who you're rating.");
    const { data: credit } = await admin
      .from("movie_credits")
      .select("person_id")
      .eq("movie_id", input.movieId)
      .eq("person_id", personId)
      .eq("role", input.role)
      .maybeSingle();
    if (!credit) throw new Error(`They aren't credited as ${input.role === "actor" ? "an actor" : "the director"} on this movie.`);
  }
  const review = input.review?.trim().slice(0, REVIEW_MAX) || null;

  let q = admin.from("ratings").select("id").eq("user_id", userId).eq("movie_id", input.movieId).eq("role", input.role);
  q = personId ? q.eq("person_id", personId) : q.is("person_id", null);
  const { data: existing } = await q.maybeSingle();
  const now = new Date().toISOString();
  if (existing) {
    const patch: { score: number; updated_at: string; review?: string | null; watched_earlier?: boolean } = { score, updated_at: now };
    if (input.review !== undefined) patch.review = review;
    if (input.role === "movie" && input.watchedEarlier !== undefined) patch.watched_earlier = input.watchedEarlier;
    const { error } = await admin.from("ratings").update(patch).eq("id", existing.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await admin
      .from("ratings")
      .insert({ user_id: userId, movie_id: input.movieId, role: input.role, person_id: personId, score, review, watched_earlier: input.role === "movie" && !!input.watchedEarlier });
    if (error) throw new Error(error.message);
  }
  // Posted to the Lobby? New ratings aren't until you choose to post them.
  let pq = admin.from("ratings").select("*").eq("user_id", userId).eq("movie_id", input.movieId).eq("role", input.role);
  pq = personId ? pq.eq("person_id", personId) : pq.is("person_id", null);
  const { data: row } = await pq.maybeSingle();
  return { posted: (row as { in_feed?: boolean } | null)?.in_feed !== false };
}

/** Post one of your ratings to the Lobby (with an optional caption), or take it back down. */
export async function setRatingPosted(
  userId: string,
  input: { movieId: string; role: RatingRole; personId?: string | null; posted: boolean; caption?: string | null; track?: unknown; still?: string | null }
): Promise<string | null> {
  const admin = createAdminClient();
  const personId = input.role === "movie" || input.role === "soundtrack" ? null : input.personId ?? null;
  const patch: Record<string, unknown> = { in_feed: input.posted };
  if (input.posted) patch.updated_at = new Date().toISOString(); // shows up fresh in the feed
  if (input.caption !== undefined) patch.review = input.caption?.trim().slice(0, REVIEW_MAX) || null;
  // The still picked to show with the post (TMDB images only).
  if (input.still !== undefined) {
    const { isStillUrl } = await import("@/services/stills.service");
    patch.still_url = input.still && isStillUrl(input.still) ? input.still : null;
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let q = (admin as unknown as { from: (t: string) => any }).from("ratings").update(patch).eq("user_id", userId).eq("movie_id", input.movieId).eq("role", input.role);
  q = personId ? q.eq("person_id", personId) : q.is("person_id", null);
  const { data: updated, error } = await q.select("id");
  if (error) throw new Error(error.message);
  const ratingId = (updated as Array<{ id: string }> | null)?.[0]?.id;

  // The soundtrack song that plays with the post.
  if (input.role === "soundtrack" && input.track !== undefined) {
    const track = cleanSong(input.track, input.movieId);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (admin as unknown as { from: (t: string) => any }).from("ratings").update({ track }).eq("user_id", userId).eq("movie_id", input.movieId).eq("role", "soundtrack").is("person_id", null);
  }
  // The rating's id when it just went up in the Lobby (so friends can be told).
  return input.posted ? ratingId ?? null : null;
}

export async function removeRating(userId: string, movieId: string, role: RatingRole, personId?: string | null): Promise<void> {
  const admin = createAdminClient();
  let q = admin.from("ratings").delete().eq("user_id", userId).eq("movie_id", movieId).eq("role", role);
  q = personId ? q.eq("person_id", personId) : q.is("person_id", null);
  const { error } = await q;
  if (error) throw new Error(error.message);
}

export async function setFollow(followerId: string, followeeId: string, follow: boolean): Promise<void> {
  if (followerId === followeeId) throw new Error("You can't follow yourself.");
  const admin = createAdminClient();
  if (follow) {
    const { error } = await admin.from("follows").upsert({ follower_id: followerId, followee_id: followeeId }, { onConflict: "follower_id,followee_id" });
    if (error) throw new Error(error.message);
    const { data: who } = await admin.from("profiles").select("display_name").eq("id", followerId).maybeSingle();
    await notify({ userId: followeeId, kind: "follow", title: `${who?.display_name ?? "Someone"} followed you`, href: `/u/${followerId}`, dedupeKey: `follow:${followerId}` }, admin);
  } else {
    await admin.from("follows").delete().eq("follower_id", followerId).eq("followee_id", followeeId);
  }
}

// ── Reads ───────────────────────────────────────────────────────────────────

/** Site-wide FlicksPicks scores for a set of movies. */
export async function getMovieScores(movieIds: string[]): Promise<Map<string, ScoreStat>> {
  if (!movieIds.length) return new Map();
  const { data } = await createAdminClient().from("movie_rating_stats").select("*").in("movie_id", movieIds);
  return new Map((data ?? []).map((r) => [r.movie_id, { avg: Number(r.avg_score), count: r.ratings }]));
}

/** Loads top-billed cast + directors for a movie if we've never stored them. */
async function ensureCredits(admin: Admin, movieId: string): Promise<void> {
  const { data: m } = await admin.from("movies").select("tmdb_id, credits_checked_at").eq("id", movieId).maybeSingle();
  if (!m?.tmdb_id || m.credits_checked_at) return;
  try {
    const d = await getMovieDetails(m.tmdb_id);
    await saveCredits(admin, movieId, d);
  } catch {
    // No credits is fine: the panel just shows the movie rating.
  }
}

async function followingIds(admin: Admin, userId: string): Promise<string[]> {
  const { data } = await admin.from("follows").select("followee_id").eq("follower_id", userId);
  return (data ?? []).map((f) => f.followee_id);
}

export async function getMovieRatingPanel(movieId: string, releaseDate: string | null, viewerId: string | null): Promise<MovieRatingPanel> {
  const admin = createAdminClient();
  await ensureCredits(admin, movieId);
  const [{ data: site }, { data: credits }, { data: perf }, mineRows, following] = await Promise.all([
    admin.from("movie_rating_stats").select("*").eq("movie_id", movieId).maybeSingle(),
    admin
      .from("movie_credits")
      .select("person_id, role, billing, people(name, profile_url)")
      .eq("movie_id", movieId)
      .order("billing"),
    admin.from("performance_rating_stats").select("*").eq("movie_id", movieId),
    viewerId
      ? admin.from("ratings").select("role, person_id, score, review, watched_earlier").eq("user_id", viewerId).eq("movie_id", movieId)
      : Promise.resolve({ data: [] as Array<{ role: RatingRole; person_id: string | null; score: number; review: string | null; watched_earlier: boolean }> }),
    viewerId ? followingIds(admin, viewerId) : Promise.resolve([] as string[]),
  ]);
  const mine = mineRows.data ?? [];
  type C = { person_id: string; role: "actor" | "director"; billing: number; people: { name: string; profile_url: string | null } | null };
  const list: CreditForRating[] = ((credits ?? []) as unknown as C[])
    .filter((c) => c.people)
    .sort((a, b) => (a.role === b.role ? a.billing - b.billing : a.role === "actor" ? -1 : 1))
    .map((c) => {
      const p = (perf ?? []).find((x) => x.person_id === c.person_id && x.role === c.role);
      const m = mine.find((x) => x.person_id === c.person_id && x.role === c.role);
      return {
        person_id: c.person_id,
        name: c.people!.name,
        profile_url: c.people!.profile_url,
        role: c.role,
        billing: c.billing,
        site: p ? { avg: Number(p.avg_score), count: p.ratings } : null,
        mine: m ? Number(m.score) : null,
      };
    });

  let friends: FriendRating[] = [];
  const visible = viewerId ? [...(await visibleRaters(viewerId, following, admin))] : [];
  if (visible.length) {
    const { data } = await admin
      .from("ratings")
      .select("user_id, role, score, review, profiles!ratings_user_id_fkey(display_name, avatar_url), people(name)")
      .eq("movie_id", movieId)
      .in("user_id", visible)
      .order("updated_at", { ascending: false })
      .limit(40);
    type F = { user_id: string; role: RatingRole; score: number; review: string | null; profiles: { display_name: string; avatar_url: string | null } | null; people: { name: string } | null };
    friends = ((data ?? []) as unknown as F[]).map((f) => ({
      user_id: f.user_id,
      name: f.profiles?.display_name ?? "Critic",
      avatar_url: f.profiles?.avatar_url ?? null,
      score: Number(f.score),
      review: f.review,
      role: f.role,
      person_name: f.people?.name ?? null,
    }));
  }

  const movieMine = mine.find((x) => x.role === "movie");
  return {
    canRate: canRate(releaseDate),
    site: site ? { avg: Number(site.avg_score), count: site.ratings } : null,
    mine: movieMine ? { score: Number(movieMine.score), review: movieMine.review, watchedEarlier: !!movieMine.watched_earlier } : null,
    credits: list,
    friends,
    soundtrackMine: (() => {
      const s = mine.find((x) => x.role === "soundtrack");
      return s ? Number(s.score) : null;
    })(),
  };
}

export interface UserRating {
  id: string;
  role: RatingRole;
  score: number;
  review: string | null;
  updated_at: string;
  created_at: string;
  watched_earlier: boolean;
  /** Posted to the Lobby (shows in your Posts grid). */
  in_feed?: boolean;
  /** The still picked to show with the post, if any. */
  still_url?: string | null;
  movie: { id: string; title: string; poster_url: string | null; release_date: string | null; genres: string[]; runtime_minutes: number | null };
  person: { id: string; name: string; profile_url: string | null } | null;
}

export async function getUserRatings(userId: string, opts: { from?: string; to?: string } = {}): Promise<UserRating[]> {
  let q = createAdminClient()
    .from("ratings")
    .select("*, movies(id, title, poster_url, release_date, genres, runtime_minutes), people(id, name, profile_url)")
    .eq("user_id", userId)
    .order("score", { ascending: false })
    .limit(2000);
  if (opts.from) q = q.gte("created_at", opts.from);
  if (opts.to) q = q.lt("created_at", opts.to);
  const { data } = await q;
  type R = Omit<UserRating, "movie" | "person"> & { movies: UserRating["movie"] | null; people: UserRating["person"] };
  return ((data ?? []) as unknown as R[])
    .filter((r) => r.movies)
    .map((r) => ({ ...r, score: Number(r.score), movie: r.movies!, person: r.people }));
}

export interface PublicProfile {
  id: string;
  display_name: string;
  /** Their saved username (shown as @handle), if they've set one. */
  username: string | null;
  avatar_url: string | null;
  bio: string | null;
  followers: number;
  following: number;
  viewerFollows: boolean;
  isPublic: boolean;
  isPremium: boolean;
  isCofounder: boolean;
}

export async function getPublicProfile(userId: string, viewerId: string | null): Promise<PublicProfile | null> {
  const admin = createAdminClient();
  const { data: p } = await admin.from("profiles").select("id, display_name, avatar_url, bio, is_bot, is_public, is_premium, is_cofounder").eq("id", userId).maybeSingle();
  if (!p || p.is_bot) return null;
  // username isn't in the generated types yet.
  const { data: u } = await (admin as unknown as { from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { maybeSingle: () => Promise<{ data: { username: string | null } | null }> } } } })
    .from("profiles")
    .select("username")
    .eq("id", userId)
    .maybeSingle();
  const [{ count: followers }, { count: following }, { data: mine }] = await Promise.all([
    admin.from("follows").select("follower_id", { count: "exact", head: true }).eq("followee_id", userId),
    admin.from("follows").select("followee_id", { count: "exact", head: true }).eq("follower_id", userId),
    viewerId
      ? admin.from("follows").select("followee_id").eq("follower_id", viewerId).eq("followee_id", userId)
      : Promise.resolve({ data: [] as Array<{ followee_id: string }> }),
  ]);
  return {
    id: p.id,
    display_name: p.display_name,
    username: u?.username ?? null,
    avatar_url: p.avatar_url,
    bio: p.bio,
    followers: followers ?? 0,
    following: following ?? 0,
    viewerFollows: (mine ?? []).length > 0,
    isPublic: p.is_public !== false,
    isPremium: !!p.is_premium,
    isCofounder: !!p.is_cofounder,
  };
}

export interface FeedItem {
  id: string;
  user_id: string;
  name: string;
  avatar_url: string | null;
  role: RatingRole;
  score: number;
  review: string | null;
  at: string;
  movie: { id: string; title: string; poster_url: string | null };
  person_name: string | null;
  social: RatingSocial;
}

/** Recent ratings from the people you follow (private profiles only if you're friends). */
export async function getFeed(viewerId: string, limit = 20): Promise<FeedItem[]> {
  const admin = createAdminClient();
  const following = await followingIds(admin, viewerId);
  const ids = [...(await visibleRaters(viewerId, following, admin))];
  if (!ids.length) return [];
  const { data } = await admin
    .from("ratings")
    .select("id, user_id, role, score, review, updated_at, profiles!ratings_user_id_fkey(display_name, avatar_url), movies(id, title, poster_url), people(name)")
    .eq("in_feed" as never, true as never)
    .in("user_id", ids)
    .order("updated_at", { ascending: false })
    .limit(limit);
  type F = {
    id: string; user_id: string; role: RatingRole; score: number; review: string | null; updated_at: string;
    profiles: { display_name: string; avatar_url: string | null } | null;
    movies: { id: string; title: string; poster_url: string | null } | null;
    people: { name: string } | null;
  };
  const rows = ((data ?? []) as unknown as F[]).filter((f) => f.movies);
  const social = await getRatingSocial(rows.map((r) => r.id), viewerId);
  return rows.map((f) => ({
    id: f.id,
    user_id: f.user_id,
    name: f.profiles?.display_name ?? "Critic",
    avatar_url: f.profiles?.avatar_url ?? null,
    role: f.role,
    score: Number(f.score),
    review: f.review,
    at: f.updated_at,
    movie: f.movies!,
    person_name: f.people?.name ?? null,
    social: social.get(f.id)!,
  }));
}

export interface PersonCard {
  id: string;
  display_name: string;
  username?: string | null;
  avatar_url: string | null;
  ratings: number;
  viewerFollows: boolean;
  /** People you follow who follow them ("Followed by Grant and Will"), up to two names. */
  mutuals?: string[];
}

/** People to follow: a name search, or (no query) friends of friends first, then your guild-mates
 * and the most active raters. */
export async function findPeople(viewerId: string, query?: string): Promise<PersonCard[]> {
  const admin = createAdminClient();
  let ids: string[] = [];
  let fof = new Map<string, string[]>();
  if (query?.trim()) {
    // By name or @username.
    const filter = userSearchFilter(query);
    const { data } = filter
      ? await (admin as unknown as { from: (t: string) => any }) // eslint-disable-line @typescript-eslint/no-explicit-any
          .from("profiles")
          .select("id")
          .or(filter)
          .eq("is_bot", false)
          .neq("id", viewerId)
          .limit(30)
      : { data: [] };
    ids = ((data ?? []) as Array<{ id: string }>).map((p) => p.id);
  } else {
    // Three independent reads at once, then the two that depend on them at once.
    const [{ data: mine }, { data: active }, { data: mine2 }] = await Promise.all([
      admin.from("guild_critics").select("guild_id, guilds!inner(is_simulation)").eq("critic_id", viewerId).eq("guilds.is_simulation", false),
      admin.from("ratings").select("user_id").order("created_at", { ascending: false }).limit(300),
      // Friends of friends: who the people you follow follow, most shared first.
      admin.from("follows").select("followee_id").eq("follower_id", viewerId).limit(500),
    ]);
    const guildIds = (mine ?? []).map((g) => g.guild_id);
    const following = (mine2 ?? []).map((f) => f.followee_id);
    const [{ data: mates }, { data: theirs }] = await Promise.all([
      guildIds.length
        ? admin.from("guild_critics").select("critic_id, profiles!inner(is_bot)").in("guild_id", guildIds).eq("profiles.is_bot", false)
        : Promise.resolve({ data: [] as Array<{ critic_id: string }> }),
      following.length
        ? admin.from("follows").select("follower_id, followee_id").in("follower_id", following).limit(5000)
        : Promise.resolve({ data: [] as Array<{ follower_id: string; followee_id: string }> }),
    ]);
    const via = new Map<string, string[]>();
    for (const f of theirs ?? []) {
      if (f.followee_id === viewerId || following.includes(f.followee_id)) continue;
      via.set(f.followee_id, [...(via.get(f.followee_id) ?? []), f.follower_id]);
    }
    fof = via;
    const fofIds = [...via.entries()].sort((a, b) => b[1].length - a[1].length).map(([id]) => id);
    ids = [...new Set([...fofIds, ...(mates ?? []).map((m) => m.critic_id), ...(active ?? []).map((a) => a.user_id)])].filter((id) => id !== viewerId).slice(0, 30);
  }
  if (!ids.length) return [];
  const viaIds = [...new Set([...fof.values()].flat())];
  // Names for "Followed by …" load with everything else.
  const [{ data: profiles }, { data: counts }, { data: follows }, { data: viaProfiles }] = await Promise.all([
    (admin as unknown as { from: (t: string) => any }).from("profiles").select("id, display_name, username, avatar_url, is_bot").in("id", ids) as Promise<{ data: Array<{ id: string; display_name: string; username: string | null; avatar_url: string | null; is_bot: boolean }> | null }>, // eslint-disable-line @typescript-eslint/no-explicit-any
    admin.from("ratings").select("user_id").in("user_id", ids).limit(5000),
    admin.from("follows").select("followee_id").eq("follower_id", viewerId).in("followee_id", ids),
    viaIds.length ? (admin as unknown as { from: (t: string) => any }).from("profiles").select("id, display_name, username").in("id", viaIds) : Promise.resolve({ data: [] }), // eslint-disable-line @typescript-eslint/no-explicit-any
  ]);
  const count = new Map<string, number>();
  for (const r of counts ?? []) count.set(r.user_id, (count.get(r.user_id) ?? 0) + 1);
  const followed = new Set((follows ?? []).map((f) => f.followee_id));
  // Names for "Followed by …".
  const nameOf = new Map(((viaProfiles ?? []) as Array<{ id: string; display_name: string; username: string | null }>).map((p) => [p.id, p.username ? `@${p.username}` : p.display_name]));
  return (profiles ?? [])
    .filter((p) => !p.is_bot)
    .map((p) => ({
      id: p.id,
      display_name: p.display_name,
      username: p.username,
      avatar_url: p.avatar_url,
      ratings: count.get(p.id) ?? 0,
      viewerFollows: followed.has(p.id),
      mutuals: (fof.get(p.id) ?? []).map((x) => nameOf.get(x)).filter((x): x is string => !!x),
    }))
    // Friends of friends first (most shared), then the most active.
    .sort((a, b) => (fof.get(b.id)?.length ?? 0) - (fof.get(a.id)?.length ?? 0) || b.ratings - a.ratings || a.display_name.localeCompare(b.display_name));
}

export async function getFollowList(userId: string, which: "followers" | "following"): Promise<Array<{ id: string; display_name: string; username: string | null; avatar_url: string | null }>> {
  const admin = createAdminClient();
  const { data } =
    which === "followers"
      ? await admin.from("follows").select("profiles!follows_follower_id_fkey(id, display_name, username, avatar_url)").eq("followee_id", userId).limit(5000)
      : await admin.from("follows").select("profiles!follows_followee_id_fkey(id, display_name, username, avatar_url)").eq("follower_id", userId).limit(5000);
  type R = { profiles: { id: string; display_name: string; username: string | null; avatar_url: string | null } | null };
  return ((data ?? []) as unknown as R[]).map((r) => r.profiles!).filter(Boolean);
}

export interface TopRow {
  id: string; // movie id, or person id
  name: string;
  image: string | null;
  sub: string | null;
  avg: number;
  count: number;
  movieId?: string;
}

/** Leaderboards from everyone's ratings. Movies and people need a few ratings to qualify. */
export async function getTopRated(kind: RatingRole, minRatings = 2, limit = 50): Promise<TopRow[]> {
  const admin = createAdminClient();
  if (kind === "movie") {
    const { data } = await admin
      .from("movie_rating_stats")
      .select("*")
      .gte("ratings", minRatings)
      .order("avg_score", { ascending: false })
      .order("ratings", { ascending: false })
      .limit(limit);
    const ids = (data ?? []).map((r) => r.movie_id);
    const { data: movies } = ids.length ? await admin.from("movies").select("id, title, poster_url, release_date").in("id", ids) : { data: [] };
    return (data ?? []).flatMap((r) => {
      const m = (movies ?? []).find((x) => x.id === r.movie_id);
      return m ? [{ id: m.id, movieId: m.id, name: m.title, image: m.poster_url, sub: m.release_date?.slice(0, 4) ?? null, avg: Number(r.avg_score), count: r.ratings }] : [];
    });
  }
  const { data } = await admin
    .from("person_rating_stats")
    .select("*")
    .eq("role", kind as "actor" | "director")
    .gte("ratings", minRatings)
    .order("avg_score", { ascending: false })
    .order("ratings", { ascending: false })
    .limit(limit);
  const ids = (data ?? []).map((r) => r.person_id);
  const { data: people } = ids.length ? await admin.from("people").select("id, name, profile_url").in("id", ids) : { data: [] };
  return (data ?? []).flatMap((r) => {
    const p = (people ?? []).find((x) => x.id === r.person_id);
    return p ? [{ id: p.id, name: p.name, image: p.profile_url, sub: kind === "actor" ? "Actor" : "Director", avg: Number(r.avg_score), count: r.ratings }] : [];
  });
}
