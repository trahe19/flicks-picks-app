import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { USE_MOCK } from "@/lib/flags";
import { currentSeasonYear } from "@/utils/season";

/**
 * Admin insights: how real people use FlicksPicks, built only from our own database.
 * Service role (bypasses RLS), so only call this from admin-gated pages.
 * "Real" = not a bot account and not a simulation league.
 * Small-scale on purpose: pulls id/user columns and counts in code, fine into the
 * thousands of users. Swap for SQL views once we outgrow it.
 */

export interface FunnelStep {
  label: string;
  hint: string;
  count: number;
}

export interface FeatureUse {
  feature: string;
  users30d: number;
  actions30d: number;
}

export interface FeedbackItem {
  kind: string | null;
  message: string;
  page: string | null;
  createdAt: string;
}

export interface Insights {
  generatedAt: string;
  users: { total: number; new7d: number; new30d: number; active30d: number };
  leagues: { total: number; drafted: number; activeThisMonth: number; avgMembers: number };
  signupsByWeek: { week: string; count: number }[];
  funnel: FunnelStep[];
  features: FeatureUse[];
  feedback: FeedbackItem[];
  data: { lastStatsRefresh: string | null; releasedMissingBoxOffice: number; releasedThisSeason: number };
}

const DAY = 86_400_000;
const db = () => createAdminClient() as unknown as SupabaseClient;

type Row = Record<string, string | null | undefined>;

function since(days: number) {
  return new Date(Date.now() - days * DAY).toISOString();
}

/** Distinct real users and total actions for one table in the last 30 days. */
async function usage(table: string, userCol: string, real: Set<string>, onlyReviews = false) {
  const dateCol = table === "draft_picks" ? "picked_at" : "created_at";
  let q = db().from(table).select(userCol).gte(dateCol, since(30)).limit(10000);
  if (onlyReviews) q = q.not("review", "is", null);
  const { data, error } = await q;
  if (error) return { users: new Set<string>(), actions: 0 };
  const rows = ((data ?? []) as unknown as Row[]).map((r) => r[userCol]).filter((u): u is string => !!u && real.has(u));
  return { users: new Set(rows), actions: rows.length };
}

export async function getInsights(): Promise<Insights> {
  const empty: Insights = {
    generatedAt: new Date().toISOString(),
    users: { total: 0, new7d: 0, new30d: 0, active30d: 0 },
    leagues: { total: 0, drafted: 0, activeThisMonth: 0, avgMembers: 0 },
    signupsByWeek: [],
    funnel: [],
    features: [],
    feedback: [],
    data: { lastStatsRefresh: null, releasedMissingBoxOffice: 0, releasedThisSeason: 0 },
  };
  if (USE_MOCK || !process.env.SUPABASE_SERVICE_ROLE_KEY) return empty;

  const [{ data: profiles }, { data: guilds }, { data: rosters }, { data: drafts }] = await Promise.all([
    db().from("profiles").select("id, created_at").eq("is_bot", false).limit(10000),
    db().from("guilds").select("id, created_at").or("is_simulation.is.null,is_simulation.eq.false").limit(10000),
    db().from("rosters").select("guild_id, critic_id").limit(20000),
    db().from("drafts").select("guild_id, status, completed_at").limit(10000),
  ]);

  const people = (profiles ?? []) as { id: string; created_at: string }[];
  const real = new Set(people.map((p) => p.id));
  const realGuilds = new Set(((guilds ?? []) as { id: string }[]).map((g) => g.id));
  const memberships = ((rosters ?? []) as { guild_id: string; critic_id: string }[]).filter((r) => realGuilds.has(r.guild_id) && real.has(r.critic_id));
  const draftedGuilds = new Set(
    ((drafts ?? []) as { guild_id: string; status: string; completed_at: string | null }[])
      .filter((d) => realGuilds.has(d.guild_id) && (d.status === "completed" || !!d.completed_at))
      .map((d) => d.guild_id),
  );

  // Feature usage over the last 30 days (distinct real users + actions).
  const [ratings, reviews, talent, follows, picks, activity, challenge, lobby, comments, reactions, push, notes] = await Promise.all([
    usage("ratings", "user_id", real),
    usage("ratings", "user_id", real, true),
    usage("talent_follows", "user_id", real),
    usage("follows", "follower_id", real),
    usage("draft_picks", "critic_id", real),
    usage("guild_activity", "actor_id", real),
    usage("challenge_entries", "user_id", real),
    usage("lobby_posts", "user_id", real),
    usage("post_comments", "user_id", real),
    usage("post_reactions", "user_id", real),
    usage("push_subscriptions", "user_id", real),
    usage("feedback", "user_id", real),
  ]);

  const active = new Set<string>();
  for (const u of [ratings, talent, follows, picks, activity, challenge, lobby, comments, reactions, notes]) u.users.forEach((id) => active.add(id));

  // A league is "active this month" if at least half its members did anything in the last 30 days.
  const membersByGuild = new Map<string, string[]>();
  for (const m of memberships) membersByGuild.set(m.guild_id, [...(membersByGuild.get(m.guild_id) ?? []), m.critic_id]);
  let activeLeagues = 0;
  for (const members of membersByGuild.values()) {
    if (members.length && members.filter((id) => active.has(id)).length / members.length >= 0.5) activeLeagues++;
  }

  const inLeague = new Set(memberships.map((m) => m.critic_id));
  const inDrafted = new Set(memberships.filter((m) => draftedGuilds.has(m.guild_id)).map((m) => m.critic_id));

  // Signups per week, last 8 weeks (oldest first).
  const weeks: { week: string; count: number }[] = [];
  for (let i = 7; i >= 0; i--) {
    const start = Date.now() - (i + 1) * 7 * DAY;
    const end = Date.now() - i * 7 * DAY;
    weeks.push({
      week: new Date(start).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      count: people.filter((p) => {
        const t = new Date(p.created_at).getTime();
        return t >= start && t < end;
      }).length,
    });
  }

  const [{ data: fb }, { data: stats }, { data: seasonMovies }] = await Promise.all([
    db().from("feedback").select("kind, message, page, created_at").order("created_at", { ascending: false }).limit(25),
    db().from("movie_stats").select("updated_at").order("updated_at", { ascending: false }).limit(1),
    db()
      .from("movies")
      .select("id, movie_stats(box_office_usd)")
      .gte("release_date", `${currentSeasonYear()}-04-01`)
      .lte("release_date", new Date().toISOString().slice(0, 10))
      .limit(5000),
  ]);
  const released = (seasonMovies ?? []) as { movie_stats: { box_office_usd: number | null } | { box_office_usd: number | null }[] | null }[];
  const missing = released.filter((m) => {
    const s = Array.isArray(m.movie_stats) ? m.movie_stats[0] : m.movie_stats;
    return !(Number(s?.box_office_usd) > 0);
  }).length;

  const count = (days: number) => people.filter((p) => p.created_at >= since(days)).length;

  return {
    generatedAt: new Date().toISOString(),
    users: { total: people.length, new7d: count(7), new30d: count(30), active30d: active.size },
    leagues: {
      total: realGuilds.size,
      drafted: draftedGuilds.size,
      activeThisMonth: activeLeagues,
      avgMembers: membersByGuild.size ? Math.round((memberships.length / membersByGuild.size) * 10) / 10 : 0,
    },
    signupsByWeek: weeks,
    funnel: [
      { label: "Signed up", hint: "Real accounts", count: people.length },
      { label: "Joined a league", hint: "On at least one real league", count: inLeague.size },
      { label: "Drafted", hint: "In a league whose draft finished", count: inDrafted.size },
      { label: "Active (30 days)", hint: "Rated, picked, posted, followed or more", count: active.size },
    ],
    features: [
      { feature: "Draft picks", ...pack(picks) },
      { feature: "League activity", ...pack(activity) },
      { feature: "Ratings", ...pack(ratings) },
      { feature: "Written reviews", ...pack(reviews) },
      { feature: "Follow actors & directors", ...pack(talent) },
      { feature: "Follow friends", ...pack(follows) },
      { feature: "Monthly Challenge", ...pack(challenge) },
      { feature: "Lobby posts (arcade)", ...pack(lobby) },
      { feature: "Comments", ...pack(comments) },
      { feature: "Reactions", ...pack(reactions) },
      { feature: "Push notifications on", ...pack(push) },
      { feature: "Help chat messages", ...pack(notes) },
    ].sort((a, b) => b.users30d - a.users30d),
    feedback: ((fb ?? []) as { kind: string | null; message: string; page: string | null; created_at: string }[]).map((f) => ({
      kind: f.kind,
      message: f.message,
      page: f.page,
      createdAt: f.created_at,
    })),
    data: {
      lastStatsRefresh: (stats as { updated_at: string }[] | null)?.[0]?.updated_at ?? null,
      releasedMissingBoxOffice: missing,
      releasedThisSeason: released.length,
    },
  };
}

function pack(u: { users: Set<string>; actions: number }) {
  return { users30d: u.users.size, actions30d: u.actions };
}
