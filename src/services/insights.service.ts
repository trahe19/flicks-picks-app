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

export interface PulsePart {
  key: "leagues" | "retention" | "growth" | "social" | "hype";
  label: string;
  weight: number;
  /** 0–100, or null when we can't measure it yet (its weight is spread over the rest). */
  score: number | null;
  value: string;
  target: string;
  why: string;
}

export interface Pulse {
  score: number;
  band: "Healthy" | "Building" | "Needs work";
  parts: PulsePart[];
}

export interface Audience {
  /** Genres people lean toward (from ratings 7+, Top Four, watched). */
  genres: { name: string; players: number }[];
  /** Most-followed actors and directors. */
  talent: { name: string; followers: number; role: string }[];
  /** Most-watchlisted movies (demand signal). */
  watchlist: { title: string; players: number }[];
  /** Most common Top Four picks. */
  favorites: { title: string; players: number }[];
  /** From the optional welcome questions (counts of players per answer). */
  answered: number;
  age: [string, number][];
  gender: [string, number][];
  theater: [string, number][];
  streaming: [string, number][];
  heard: [string, number][];
  statedGenres: [string, number][];
}

export interface Usage {
  /** Most-visited pages over 30 days: views and distinct players. */
  pages: { path: string; views: number; players: number }[];
  /** Lobby A/B test: views and reactions per player in each group. */
  experiment: { variant: string; players: number; views: number; viewsPerPlayer: number; lessLikeThis: number }[];
  tracked: boolean;
}

export interface Insights {
  generatedAt: string;
  audience: Audience;
  usage: Usage;
  pulse: Pulse;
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
  let q = db().from(table).select(`${userCol}, ${dateCol}`).gte(dateCol, since(30)).limit(10000);
  if (onlyReviews) q = q.not("review", "is", null);
  const { data, error } = await q;
  const users = new Set<string>();
  const users7d = new Set<string>();
  if (error) return { users, users7d, actions: 0 };
  const cut = since(7);
  let actions = 0;
  for (const r of (data ?? []) as unknown as Row[]) {
    const u = r[userCol];
    if (!u || !real.has(u)) continue;
    actions++;
    users.add(u);
    if ((r[dateCol] ?? "") >= cut) users7d.add(u);
  }
  return { users, users7d, actions };
}

export async function getInsights(): Promise<Insights> {
  const empty: Insights = {
    generatedAt: new Date().toISOString(),
    pulse: { score: 0, band: "Needs work", parts: [] },
    audience: { genres: [], talent: [], watchlist: [], favorites: [], answered: 0, age: [], gender: [], theater: [], streaming: [], heard: [], statedGenres: [] },
    usage: { pages: [], experiment: [], tracked: false },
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
    db().from("guild_critics").select("guild_id, critic_id").limit(20000),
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
  const active7d = new Set<string>();
  for (const u of [ratings, talent, follows, picks, activity, challenge, lobby, comments, reactions, notes]) {
    u.users.forEach((id) => active.add(id));
    u.users7d.forEach((id) => active7d.add(id));
  }
  const social = new Set<string>();
  for (const u of [lobby, comments, reactions, follows, activity]) u.users.forEach((id) => social.add(id));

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
      .eq("original_language", "en")
      .gte("popularity", 3)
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
  const prev30 = people.filter((p) => p.created_at >= since(60) && p.created_at < since(30)).length;
  const avgMembers = membersByGuild.size ? memberships.length / membersByGuild.size : 0;

  const pulse = buildPulse({
    leagues: membersByGuild.size,
    activeLeagues,
    players: people.length,
    active30d: active.size,
    active7d: active7d.size,
    new30d: count(30),
    prev30d: prev30,
    avgMembers,
    social: social.size,
  });

  const [audience, usageData] = await Promise.all([getAudience(real).catch(() => empty.audience), getUsage(real).catch(() => empty.usage)]);

  return {
    generatedAt: new Date().toISOString(),
    pulse,
    audience,
    usage: usageData,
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
      { label: "Still playing", hint: "Drafted and active in the last 30 days", count: [...inDrafted].filter((id) => active.has(id)).length },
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

const clamp100 = (x: number) => Math.max(0, Math.min(100, Math.round(x)));
const pct = (n: number, d: number) => (d ? n / d : 0);

/**
 * FlicksPicks Pulse: one 0–100 number for "is this working?", in the style of a
 * weighted health score. Each part scores value/target (capped at 100); weights
 * favour leagues and retention because those are what keep a fantasy game alive.
 * Targets are early-stage guesses: tune them as real seasons come in.
 * Hype (mentions, followers, invite clicks) isn't measured yet, so its weight is
 * spread across the other parts until it is.
 */
/** Beta-stage goals. Rates alone look perfect with 10 friends, so each part also needs volume. Raise these as we grow. */
const GOALS = { activeLeagues: 25, monthlyActive: 200, newPerMonth: 100, socialPlayers: 80 };

function buildPulse(m: {
  leagues: number;
  activeLeagues: number;
  players: number;
  active30d: number;
  active7d: number;
  new30d: number;
  prev30d: number;
  avgMembers: number;
  social: number;
}): Pulse {
  const activeLeagueRate = pct(m.activeLeagues, m.leagues);
  const monthlyActive = pct(m.active30d, m.players);
  const weeklyOfMonthly = pct(m.active7d, m.active30d);
  const growth = m.prev30d ? m.new30d / m.prev30d - 1 : m.new30d > 0 ? 1 : 0;
  const socialRate = pct(m.social, m.active30d);

  const parts: PulsePart[] = [
    {
      key: "leagues",
      label: "League health",
      weight: 35,
      score: clamp100((Math.min(1, activeLeagueRate / 0.7) * 0.5 + Math.min(1, m.activeLeagues / GOALS.activeLeagues) * 0.5) * 100),
      value: `${m.activeLeagues} of ${m.leagues} leagues active (${Math.round(activeLeagueRate * 100)}%)`,
      target: `70% of leagues active · ${GOALS.activeLeagues} active leagues`,
      why: "Leagues are the product. A dead league loses everyone in it at once.",
    },
    {
      key: "retention",
      label: "Coming back",
      weight: 25,
      score: clamp100((Math.min(1, monthlyActive / 0.6) * 0.3 + Math.min(1, weeklyOfMonthly / 0.5) * 0.2 + Math.min(1, m.active30d / GOALS.monthlyActive) * 0.5) * 100),
      value: `${m.active30d} active this month (${Math.round(monthlyActive * 100)}%) · ${Math.round(weeklyOfMonthly * 100)}% of them this week`,
      target: `60% monthly · 50% weekly-of-monthly · ${GOALS.monthlyActive} active players`,
      why: "Weekly over monthly (like DAU/MAU, but for a monthly game) shows a habit forming.",
    },
    {
      key: "growth",
      label: "Growth",
      weight: 15,
      score: clamp100((Math.min(1, m.new30d / GOALS.newPerMonth) * 0.4 + Math.min(1, Math.max(0, growth) / 0.2) * 0.2 + Math.min(1, m.avgMembers / 8) * 0.4) * 100),
      value: `${m.new30d} new players (${growth >= 0 ? "+" : ""}${Math.round(growth * 100)}% vs prior 30 days) · ${m.avgMembers.toFixed(1)} per league`,
      target: `${GOALS.newPerMonth} new a month · +20% a month · 8 players per league`,
      why: "New players and full leagues are how commissioners recruit for us.",
    },
    {
      key: "social",
      label: "Social",
      weight: 15,
      score: clamp100((Math.min(1, socialRate / 0.4) * 0.5 + Math.min(1, m.social / GOALS.socialPlayers) * 0.5) * 100),
      value: `${m.social} players (${Math.round(socialRate * 100)}% of active) posted, commented, reacted or followed`,
      target: `40% of active players · ${GOALS.socialPlayers} social players`,
      why: "Trash talk and friends' posts are what bring people back between release dates.",
    },
    {
      key: "hype",
      label: "Hype online",
      weight: 10,
      score: null,
      value: "Not tracked yet",
      target: "Mentions, followers, invite-link clicks",
      why: "Needs Vercel Analytics (traffic sources) plus a weekly count of social followers.",
    },
  ];

  const measured = parts.filter((p) => p.score !== null);
  const totalWeight = measured.reduce((n, p) => n + p.weight, 0) || 1;
  const score = clamp100(measured.reduce((n, p) => n + (p.score as number) * p.weight, 0) / totalWeight);
  return { score, band: score >= 70 ? "Healthy" : score >= 40 ? "Building" : "Needs work", parts };
}

/** Who our players are by taste. Counts distinct real players, never shows who. */
async function getAudience(real: Set<string>): Promise<Audience> {
  type MovieRef = { title: string; genres: string[] | null } | null;
  const [rated, top, watched, wl, follows] = await Promise.all([
    db().from("ratings").select("user_id, score, movie:movies(title, genres)").eq("role", "movie").gte("score", 7).limit(10000),
    db().from("top_four").select("user_id, movie:movies(title, genres)").limit(10000),
    db().from("watched").select("user_id, movie:movies(title, genres)").limit(10000),
    db().from("watchlist").select("user_id, movie:movies(title)").limit(10000),
    db().from("talent_follows").select("user_id, name, role").limit(10000),
  ]);
  const genreFans = new Map<string, Set<string>>();
  const addGenres = (rows: unknown) => {
    for (const r of (rows ?? []) as { user_id: string; movie: MovieRef }[]) {
      if (!real.has(r.user_id)) continue;
      for (const g of r.movie?.genres ?? []) genreFans.set(g, (genreFans.get(g) ?? new Set()).add(r.user_id));
    }
  };
  addGenres(rated.data);
  addGenres(top.data);
  addGenres(watched.data);

  const tally = (rows: unknown, key: (r: Record<string, unknown>) => string | null) => {
    const m = new Map<string, Set<string>>();
    for (const r of (rows ?? []) as Record<string, unknown>[]) {
      const k = key(r);
      const u = r.user_id as string;
      if (!k || !real.has(u)) continue;
      m.set(k, (m.get(k) ?? new Set()).add(u));
    }
    return [...m.entries()].map(([k, v]) => ({ k, n: v.size })).sort((a, b) => b.n - a.n).slice(0, 8);
  };
  const roleOf = new Map<string, string>();
  for (const f of (follows.data ?? []) as { name: string; role: string }[]) roleOf.set(f.name, f.role);

  // Optional welcome answers (table may not exist yet).
  const priv = await db().from("profile_private").select("user_id, age_range, gender, theater_freq, streaming, how_heard, fav_genres").limit(20000);
  const answers = ((priv.error ? [] : priv.data) ?? []) as { user_id: string; age_range: string | null; gender: string | null; theater_freq: string | null; streaming: string[] | null; how_heard: string | null; fav_genres: string[] | null }[];
  const mine = answers.filter((a) => real.has(a.user_id));
  const count = (vals: (string | null | undefined)[]) => {
    const m = new Map<string, number>();
    for (const v of vals) if (v) m.set(v, (m.get(v) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };

  return {
    answered: mine.length,
    age: count(mine.map((a) => a.age_range)),
    gender: count(mine.map((a) => a.gender)),
    theater: count(mine.map((a) => a.theater_freq)),
    streaming: count(mine.flatMap((a) => a.streaming ?? [])),
    heard: count(mine.map((a) => a.how_heard)),
    statedGenres: count(mine.flatMap((a) => a.fav_genres ?? [])),
    genres: [...genreFans.entries()].map(([name, set]) => ({ name, players: set.size })).sort((a, b) => b.players - a.players).slice(0, 10),
    talent: tally(follows.data, (r) => r.name as string).map(({ k, n }) => ({ name: k, followers: n, role: roleOf.get(k) ?? "actor" })),
    watchlist: tally(wl.data, (r) => (r.movie as { title: string } | null)?.title ?? null).map(({ k, n }) => ({ title: k, players: n })),
    favorites: tally(top.data, (r) => (r.movie as { title: string } | null)?.title ?? null).map(({ k, n }) => ({ title: k, players: n })),
  };
}

/** Page views and the Lobby A/B test, from our own events table (empty until it's migrated). */
async function getUsage(real: Set<string>): Promise<Usage> {
  const { data, error } = await db().from("events").select("user_id, name, path, variant").gte("created_at", since(30)).in("name", ["page_view", "lobby_view", "less_like_this"]).limit(50000);
  if (error) return { pages: [], experiment: [], tracked: false };
  const rows = ((data ?? []) as { user_id: string | null; name: string; path: string | null; variant: string | null }[]).filter((r) => !r.user_id || real.has(r.user_id));

  const pages = new Map<string, { views: number; players: Set<string> }>();
  for (const r of rows.filter((r) => r.name === "page_view" && r.path)) {
    const p = pages.get(r.path!) ?? { views: 0, players: new Set<string>() };
    p.views++;
    if (r.user_id) p.players.add(r.user_id);
    pages.set(r.path!, p);
  }

  const groupOf = new Map<string, string>();
  const exp = new Map<string, { players: Set<string>; views: number; less: number }>();
  for (const r of rows.filter((r) => r.name === "lobby_view" && r.variant?.startsWith("lobby_rank:") && r.user_id)) {
    const v = r.variant!.split(":")[1];
    groupOf.set(r.user_id!, v);
    const e = exp.get(v) ?? { players: new Set<string>(), views: 0, less: 0 };
    e.players.add(r.user_id!);
    e.views++;
    exp.set(v, e);
  }
  for (const r of rows.filter((r) => r.name === "less_like_this" && r.user_id)) {
    const v = groupOf.get(r.user_id!);
    if (v && exp.has(v)) exp.get(v)!.less++;
  }

  return {
    tracked: true,
    pages: [...pages.entries()].map(([path, p]) => ({ path, views: p.views, players: p.players.size })).sort((a, b) => b.views - a.views).slice(0, 15),
    experiment: [...exp.entries()].map(([variant, e]) => ({ variant, players: e.players.size, views: e.views, viewsPerPlayer: Math.round((e.views / Math.max(1, e.players.size)) * 10) / 10, lessLikeThis: e.less })),
  };
}
