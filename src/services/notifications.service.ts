/**
 * The in-site notification bell. Anything can call notify(); the daily job adds
 * release-day nudges and "rate it" reminders. SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { sendPush } from "@/services/push.service";
import { addDays, isoDay } from "@/utils/clock";
import { openMonth } from "@/utils/challenge";
import { listOfTheWeek, weeklyHref } from "@/utils/templates";
import type { NotificationRow } from "@/types/database";

type Admin = ReturnType<typeof createAdminClient>;

export interface NotifyInput {
  userId: string;
  kind: string;
  title: string;
  body?: string | null;
  href?: string | null;
  /** Same key twice for the same person = one notification. */
  dedupeKey?: string | null;
}

export async function notify(input: NotifyInput | NotifyInput[], admin: Admin = createAdminClient()): Promise<void> {
  const list = Array.isArray(input) ? input : [input];
  if (!list.length) return;
  const rows = list.map((n) => ({
    user_id: n.userId,
    kind: n.kind,
    title: n.title.slice(0, 200),
    body: n.body?.slice(0, 500) ?? null,
    href: n.href ?? null,
    dedupe_key: n.dedupeKey ?? null,
  }));
  // Rows with a dedupe key skip quietly if the person already has one. (The unique index is
  // partial, so ON CONFLICT can't target it: look up existing keys first, then insert the rest.)
  let keyed = rows.filter((r) => r.dedupe_key);
  const plain = rows.filter((r) => !r.dedupe_key);
  if (keyed.length) {
    const { data: have } = await admin
      .from("notifications")
      .select("user_id, dedupe_key")
      .in("user_id", [...new Set(keyed.map((r) => r.user_id))])
      .in("dedupe_key", [...new Set(keyed.map((r) => r.dedupe_key!))]);
    const taken = new Set((have ?? []).map((h) => `${h.user_id}|${h.dedupe_key}`));
    const fresh = new Map<string, (typeof keyed)[number]>();
    for (const r of keyed) if (!taken.has(`${r.user_id}|${r.dedupe_key}`)) fresh.set(`${r.user_id}|${r.dedupe_key}`, r);
    keyed = [...fresh.values()];
  }
  const all = [...keyed, ...plain];
  if (!all.length) return;
  const { error } = await admin.from("notifications").insert(all);
  // Also to people's phones / desktops (if they turned that on). Never blocks the bell.
  const toPhones = () =>
    sendPush(all.map((r) => ({ userId: r.user_id, kind: r.kind, title: r.title, body: r.body, href: r.href }))).catch((e) => console.error("push failed:", e));
  if (!error) {
    await toPhones();
    return;
  }
  // A duplicate snuck in between the lookup and the insert: insert one by one, skipping dupes.
  if (error.code !== "23505") {
    console.error("notify failed:", error.message);
    return;
  }
  for (const r of all) await admin.from("notifications").insert(r);
  await toPhones();
}

export async function getNotifications(userId: string, limit = 30): Promise<{ items: NotificationRow[]; unread: number }> {
  const admin = createAdminClient();
  const [{ data }, { count }] = await Promise.all([
    admin.from("notifications").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(limit),
    admin.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).is("read_at", null),
  ]);
  return { items: data ?? [], unread: count ?? 0 };
}

export async function unreadCount(userId: string): Promise<number> {
  const { count } = await createAdminClient()
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .is("read_at", null);
  return count ?? 0;
}

export async function markAllRead(userId: string): Promise<void> {
  await createAdminClient().from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", userId).is("read_at", null);
}

/**
 * Daily: "X is out today" for movies on your watchlist or a fantasy roster, and a
 * "Seen X yet? Rate it" nudge 10 days later if you haven't rated it.
 */
export async function runReleaseNudges(now: Date = new Date()): Promise<number> {
  const admin = createAdminClient();
  const today = isoDay(now);
  const tenAgo = addDays(today, -10);
  const { data: movies } = await admin.from("movies").select("id, title, release_date").in("release_date", [today, tenAgo]);
  if (!movies?.length) return 0;
  const ids = movies.map((m) => m.id);
  const [{ data: watch }, { data: rostered }] = await Promise.all([
    admin.from("watchlist").select("user_id, movie_id").in("movie_id", ids),
    admin.from("roster_movies").select("movie_id, rosters!inner(critic_id, guilds!inner(is_simulation))").in("movie_id", ids).eq("rosters.guilds.is_simulation", false),
  ]);
  type R = { movie_id: string; rosters: { critic_id: string } };
  const pairs = new Map<string, { userId: string; movieId: string }>();
  for (const w of watch ?? []) pairs.set(`${w.user_id}|${w.movie_id}`, { userId: w.user_id, movieId: w.movie_id });
  for (const r of (rostered ?? []) as unknown as R[]) pairs.set(`${r.rosters.critic_id}|${r.movie_id}`, { userId: r.rosters.critic_id, movieId: r.movie_id });
  if (!pairs.size) return 0;

  const users = [...new Set([...pairs.values()].map((p) => p.userId))];
  const [{ data: bots }, { data: rated }] = await Promise.all([
    admin.from("profiles").select("id").in("id", users).eq("is_bot", true),
    admin.from("ratings").select("user_id, movie_id").in("movie_id", ids).in("user_id", users).eq("role", "movie"),
  ]);
  const botSet = new Set((bots ?? []).map((b) => b.id));
  const ratedSet = new Set((rated ?? []).map((r) => `${r.user_id}|${r.movie_id}`));
  const byId = new Map(movies.map((m) => [m.id, m]));
  const out: NotifyInput[] = [];
  for (const [key, p] of pairs) {
    if (botSet.has(p.userId)) continue;
    const m = byId.get(p.movieId)!;
    if (m.release_date === today) {
      out.push({ userId: p.userId, kind: "release", title: `${m.title} is in theaters today`, body: "Seen it? Rate it when you do.", href: `/movies/${m.id}`, dedupeKey: `release:${m.id}` });
    } else if (!ratedSet.has(key)) {
      out.push({ userId: p.userId, kind: "rate_reminder", title: `Seen ${m.title} yet?`, body: "Rate it 1.0 to 10.0. It goes in your diary and your Wrapped.", href: `/movies/${m.id}`, dedupeKey: `rate:${m.id}` });
    }
  }
  await notify(out, admin);
  return out.length;
}

/**
 * Leagues with auto-fill off: a few days before each month, remind critics whose lineup
 * for that month still has open spots (they'd score nothing). Once per critic per month.
 */
export async function runLineupReminders(now: Date = new Date()): Promise<number> {
  const admin = createAdminClient();
  const soon = new Date(now.getTime() + 4 * 86_400_000);
  if (soon.getUTCMonth() === now.getUTCMonth()) return 0; // only in the last few days of a month
  const month = soon.getUTCMonth() + 1;
  const season = soon.getUTCFullYear();
  if (month < 4 || month > 12) return 0; // regular season is April–December
  const { data: guilds } = await admin
    .from("guilds")
    .select("id, name, max_starters_per_month")
    .eq("auto_fill", false)
    .eq("season_year", season)
    .or("is_simulation.is.null,is_simulation.eq.false");
  if (!guilds?.length) return 0;
  const { data: rosters } = await admin
    .from("rosters")
    .select("guild_id, critic_id, roster_movies(is_starter, movies(release_date))")
    .eq("season_year", season)
    .in("guild_id", guilds.map((g) => g.id));
  type R = { guild_id: string; critic_id: string; roster_movies: Array<{ is_starter: boolean | null; movies: { release_date: string | null } | null }> };
  const prefix = `${season}-${String(month).padStart(2, "0")}`;
  const out: NotifyInput[] = [];
  for (const r of (rosters ?? []) as unknown as R[]) {
    const g = guilds.find((x) => x.id === r.guild_id)!;
    const inMonth = r.roster_movies.filter((rm) => rm.movies?.release_date?.startsWith(prefix));
    const chosen = inMonth.filter((rm) => rm.is_starter === true).length;
    const want = Math.min(g.max_starters_per_month ?? 2, inMonth.length);
    if (chosen >= want || inMonth.length === 0) continue;
    out.push({
      userId: r.critic_id,
      kind: "lineup",
      title: `Set your lineup for ${new Date(`${prefix}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" })}`,
      body: `${g.name} doesn't auto-fill. Open spots score nothing.`,
      href: `/guilds/${g.id}/lineup`,
      dedupeKey: `lineup:${g.id}:${prefix}`,
    });
  }
  await notify(out, admin);
  return out.length;
}

/**
 * Tell the people who follow you that you posted something to the Lobby. One notification per
 * friend per day at most, so a busy poster doesn't flood anyone. Call it from a server action
 * inside after(), so posting never waits on it.
 */
export async function friendPosted(posterId: string, postId: string, what: string): Promise<void> {
  try {
    const admin = createAdminClient();
    const [{ data: who }, { data: fans }] = await Promise.all([
      admin.from("profiles").select("display_name").eq("id", posterId).maybeSingle(),
      admin.from("follows").select("follower_id").eq("followee_id", posterId).limit(2000),
    ]);
    const ids = (fans ?? []).map((f) => f.follower_id).filter((id) => id !== posterId);
    if (!ids.length) return;
    const name = who?.display_name ?? "A friend";
    const day = isoDay(new Date());
    await notify(
      ids.map((userId) => ({ userId, kind: "friend_post", title: `${name} ${what}`, body: "See it in the Lobby.", href: `/r/${postId}`, dedupeKey: `friendpost:${posterId}:${day}` })),
      admin,
    );
  } catch (e) {
    console.error("friend post notify failed:", e);
  }
}

/** Today's date in Eastern time (the daily games roll over at local midnight for most players). */
function easternDay(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/**
 * Evening nudges (see /api/cron/evening): a phone reminder for anyone who hasn't played today's
 * Movie Quiz, and "what's new" notes when the list of the week or a monthly challenge opens.
 * Everyone gets these unless they turn the category off.
 */
export async function runEveningNudges(now: Date = new Date()): Promise<{ quiz: number; highlights: number }> {
  const admin = createAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = admin as unknown as { from: (t: string) => any };
  const day = easternDay(now);

  // Daily quiz: for people with notifications on who haven't played. It goes in the bell too, so
  // what shows on your phone is always in the app.
  const { data: subs } = await db.from("push_subscriptions").select("user_id").limit(10000);
  const withPhones = [...new Set(((subs ?? []) as Array<{ user_id: string }>).map((s) => s.user_id))];
  let quiz = 0;
  if (withPhones.length) {
    const { data: played } = await admin.from("arcade_results").select("user_id").eq("game", "quiz_daily").eq("round_key", day).in("user_id", withPhones);
    const done = new Set((played ?? []).map((p) => p.user_id));
    const todo = withPhones.filter((u) => !done.has(u));
    quiz = todo.length;
    const notes = todo.map((userId) => ({ userId, kind: "daily_quiz", title: "Today's Movie Quiz is up", body: "10 questions, 15 seconds each. Keep your streak going.", href: "/arcade/quiz", dedupeKey: `quiz:${day}` }));
    for (let i = 0; i < notes.length; i += 500) await notify(notes.slice(i, i + 500), admin);
  }

  // What's new: once per week / per monthly challenge, in the bell and on phones.
  const week = listOfTheWeek(now);
  const month = openMonth(now);
  const { data: people } = await db.from("profiles").select("id").or("is_bot.is.null,is_bot.eq.false").limit(5000);
  const everyone = ((people ?? []) as Array<{ id: string }>).map((p) => p.id);
  const notes: NotifyInput[] = [];
  for (const userId of everyone) {
    notes.push({ userId, kind: "highlight_week", title: `List of the week: ${week.title}`, body: "Everyone's posting their take this week. What's yours?", href: weeklyHref(week), dedupeKey: `highlight:week:${week.since.slice(0, 10)}` });
    notes.push({ userId, kind: "highlight_month", title: `The ${monthName(month)} challenge is open`, body: "Build a lineup under the cap before it locks.", href: `/arcade/monthly/${month}`, dedupeKey: `highlight:month:${month}` });
  }
  for (let i = 0; i < notes.length; i += 500) await notify(notes.slice(i, i + 500), admin);
  return { quiz, highlights: notes.length };
}

function monthName(m: string): string {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, 15)).toLocaleString("en-US", { month: "long", timeZone: "UTC" });
}
