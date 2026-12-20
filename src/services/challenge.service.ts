/**
 * Arcade Monthly Challenge: salary-cap lineups of each month's new releases,
 * scored with league fantasy points. Open to everyone all year. SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { getMovieDetails } from "@/lib/tmdb/client";
import { saveCredits } from "@/services/talent-catalog.service";
import { syncSeasonCatalog, refreshMovieStats } from "@/services/catalog.service";
import { captureWindowStats } from "@/services/lineup.service";
import { POOL_MIN_POPULARITY } from "@/services/movie.service";
import { moviePoints } from "@/utils/scoring-rules";
import { talentShare, SCORING_BILLING_MAX } from "@/utils/talent";
import { mapLimit } from "@/utils/async";
import {
  SLOTS,
  addMonths,
  challengeStatus,
  finalDate,
  monthKey,
  monthRange,
  movieValue,
  priceItems,
  validateLineup,
  type ChallengeKind,
  type ChallengeStatus,
  type PickInput,
} from "@/utils/challenge";

type Admin = ReturnType<typeof createAdminClient>;

const MOVIES_PER_MONTH = 40;
const MIN_MONTH_MOVIES = 12;

export interface PoolItem {
  key: string;
  kind: ChallengeKind;
  name: string;
  image: string | null;
  detail: string; // release date for movies; their movies for people
  release: string | null; // first release in the month
  movieId: string | null;
  salary: number;
  points: number;
}

export interface BoardRow {
  user_id: string;
  name: string;
  avatar_url: string | null;
  points: number;
  rank: number;
  isMe: boolean;
}

export interface ChallengeView {
  month: string;
  status: ChallengeStatus;
  pool: PoolItem[];
  entry: { picks: PickInput[]; salary_used: number; points: number; rank: number | null } | null;
  entrants: number;
  board: BoardRow[];
  friends: BoardRow[];
}

// ── Pool ────────────────────────────────────────────────────────────────────

/** Builds (or tops up) a month's pool while it's open. Salaries never change once set. */
export async function ensurePool(month: string): Promise<void> {
  const admin = createAdminClient();
  const status = challengeStatus(month);
  const { count } = await admin.from("challenge_pool").select("item_key", { count: "exact", head: true }).eq("month", month);
  if (status !== "open" && (count ?? 0) > 0) return;

  const { from, to } = monthRange(month);
  const loadMovies = () =>
    admin
      .from("movies")
      .select("id, tmdb_id, popularity, credits_checked_at")
      .gte("release_date", from)
      .lte("release_date", to)
      .eq("original_language", "en")
      .gte("popularity", POOL_MIN_POPULARITY)
      .order("popularity", { ascending: false })
      .limit(MOVIES_PER_MONTH);
  let { data: movies } = await loadMovies();
  // Months outside the April–December season (and far-off months) may not be loaded yet.
  if ((movies ?? []).length < MIN_MONTH_MOVIES) {
    await syncSeasonCatalog(Number(month.slice(0, 4)), { from, to });
    ({ data: movies } = await loadMovies());
  }
  const list = movies ?? [];
  if (!list.length) return;

  // Top-billed cast + directors for the pool.
  await mapLimit(list.filter((m) => !m.credits_checked_at && m.tmdb_id), 6, async (m) => {
    await saveCredits(admin, m.id, await getMovieDetails(m.tmdb_id as number));
    return true;
  });
  const { data: credits } = await admin
    .from("movie_credits")
    .select("movie_id, person_id, role, billing")
    .in("movie_id", list.map((m) => m.id))
    .lte("billing", SCORING_BILLING_MAX);
  type C = { movie_id: string; person_id: string; role: "actor" | "director"; billing: number };
  // Expected value: a movie's buzz; a person's share of each of their movies that month
  // (so a co-lead prices at about 60% of the lead of the same movie, and a director like the lead).
  const mValue = new Map(list.map((m) => [m.id, movieValue(Number(m.popularity ?? 0))]));
  const people = new Map<string, { kind: ChallengeKind; person_id: string; value: number }>();
  for (const c of (credits ?? []) as unknown as C[]) {
    const share = talentShare(c.role, c.billing);
    if (share <= 0) continue;
    const key = `${c.role}:${c.person_id}`;
    const p = people.get(key) ?? { kind: c.role, person_id: c.person_id, value: 0 };
    p.value += share * (mValue.get(c.movie_id) ?? 0);
    people.set(key, p);
  }
  const salaries = priceItems([
    ...list.map((m) => ({ key: `movie:${m.id}`, kind: "movie" as const, value: mValue.get(m.id) ?? 0 })),
    ...[...people.entries()].map(([key, p]) => ({ key, kind: p.kind, value: p.value })),
  ]);

  const rows: Array<{ month: string; item_key: string; kind: ChallengeKind; movie_id: string | null; person_id: string | null; salary: number; popularity: number }> = [];
  for (const m of list) {
    const key = `movie:${m.id}`;
    rows.push({ month, item_key: key, kind: "movie", movie_id: m.id, person_id: null, salary: salaries.get(key)!, popularity: Number(m.popularity ?? 0) });
  }
  for (const [key, p] of people) {
    rows.push({ month, item_key: key, kind: p.kind, movie_id: null, person_id: p.person_id, salary: salaries.get(key)!, popularity: Math.round(p.value * 100) / 100 });
  }
  // Insert only new items, so a salary someone already paid never moves.
  await admin.from("challenge_pool").upsert(rows, { onConflict: "month,item_key", ignoreDuplicates: true });
}

/** Each talent's qualifying movies (English, top-2 billed or director) released in the month. */
async function talentCredits(admin: Admin, month: string, personIds: string[]) {
  if (!personIds.length) return [] as Array<{ person_id: string; role: "actor" | "director"; billing: number; movie: { id: string; title: string; release_date: string | null } }>;
  const { from, to } = monthRange(month);
  const { data } = await admin
    .from("movie_credits")
    .select("person_id, role, billing, movies!inner(id, title, release_date, original_language)")
    .in("person_id", personIds)
    .lte("billing", SCORING_BILLING_MAX)
    .gte("movies.release_date", from)
    .lte("movies.release_date", to)
    .eq("movies.original_language", "en");
  type R = { person_id: string; role: "actor" | "director"; billing: number; movies: { id: string; title: string; release_date: string | null } };
  return ((data ?? []) as unknown as R[]).map((r) => ({ person_id: r.person_id, role: r.role, billing: r.billing, movie: r.movies }));
}

async function loadPool(admin: Admin, month: string): Promise<PoolItem[]> {
  const { data: rows } = await admin.from("challenge_pool").select("*").eq("month", month);
  const pool = rows ?? [];
  const movieIds = pool.filter((r) => r.movie_id).map((r) => r.movie_id!);
  const personIds = pool.filter((r) => r.person_id).map((r) => r.person_id!);
  const [{ data: movies }, { data: people }, credits] = await Promise.all([
    movieIds.length ? admin.from("movies").select("id, title, poster_url, release_date").in("id", movieIds) : Promise.resolve({ data: [] as Array<{ id: string; title: string; poster_url: string | null; release_date: string | null }> }),
    personIds.length ? admin.from("people").select("id, name, profile_url").in("id", personIds) : Promise.resolve({ data: [] as Array<{ id: string; name: string; profile_url: string | null }> }),
    talentCredits(admin, month, personIds),
  ]);
  const mById = new Map((movies ?? []).map((m) => [m.id, m]));
  const pById = new Map((people ?? []).map((p) => [p.id, p]));
  const fmt = (d: string | null) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "TBA");
  return pool
    .map((r): PoolItem | null => {
      if (r.kind === "movie") {
        const m = mById.get(r.movie_id!);
        if (!m) return null;
        return { key: r.item_key, kind: "movie", name: m.title, image: m.poster_url, detail: fmt(m.release_date), release: m.release_date, movieId: m.id, salary: r.salary, points: Number(r.points) };
      }
      const p = pById.get(r.person_id!);
      if (!p) return null;
      const mine = credits.filter((c) => c.person_id === r.person_id && c.role === r.kind).sort((a, b) => (a.movie.release_date ?? "").localeCompare(b.movie.release_date ?? ""));
      return {
        key: r.item_key,
        kind: r.kind,
        name: p.name,
        image: p.profile_url,
        detail: mine.map((c) => c.movie.title).join(", ") || "No movie this month",
        release: mine[0]?.movie.release_date ?? null,
        movieId: mine[0]?.movie.id ?? null,
        salary: r.salary,
        points: Number(r.points),
      };
    })
    .filter((x): x is PoolItem => !!x)
    .sort((a, b) => b.salary - a.salary || a.name.localeCompare(b.name));
}

// ── Entries ─────────────────────────────────────────────────────────────────

export async function saveEntry(userId: string, month: string, picks: PickInput[]): Promise<void> {
  if (challengeStatus(month) !== "open") throw new Error("This month's lineups are locked.");
  const admin = createAdminClient();
  const { data: prof } = await admin.from("profiles").select("is_bot").eq("id", userId).maybeSingle();
  if (!prof || prof.is_bot) throw new Error("Sign in to play.");
  const { data: pool } = await admin.from("challenge_pool").select("item_key, salary").eq("month", month);
  const salary = new Map((pool ?? []).map((p) => [p.item_key, p.salary]));
  const err = validateLineup(picks, (k) => salary.get(k));
  if (err) throw new Error(err);
  const clean = SLOTS.map((s) => ({ slot: s.key, key: picks.find((p) => p.slot === s.key)!.key }));
  const used = clean.reduce((n, p) => n + (salary.get(p.key) ?? 0), 0);
  const { error } = await admin
    .from("challenge_entries")
    .upsert({ month, user_id: userId, picks: clean, salary_used: used, updated_at: new Date().toISOString() }, { onConflict: "month,user_id" });
  if (error) throw new Error(error.message);
}

export async function getChallenge(month: string, viewerId: string | null): Promise<ChallengeView> {
  const admin = createAdminClient();
  await ensurePool(month);
  const status = challengeStatus(month);
  const [pool, { data: entries }, following] = await Promise.all([
    loadPool(admin, month),
    admin
      .from("challenge_entries")
      .select("user_id, picks, salary_used, points, rank, profiles(display_name, avatar_url)")
      .eq("month", month)
      .order("points", { ascending: false })
      .limit(5000),
    viewerId ? admin.from("follows").select("followee_id").eq("follower_id", viewerId) : Promise.resolve({ data: [] as Array<{ followee_id: string }> }),
  ]);
  type E = { user_id: string; picks: PickInput[]; salary_used: number; points: number; rank: number | null; profiles: { display_name: string; avatar_url: string | null } | null };
  const all = (entries ?? []) as unknown as E[];
  const row = (e: E, i: number): BoardRow => ({
    user_id: e.user_id,
    name: e.profiles?.display_name ?? "Player",
    avatar_url: e.profiles?.avatar_url ?? null,
    points: Number(e.points),
    rank: e.rank ?? i + 1,
    isMe: e.user_id === viewerId,
  });
  const ranked = all.map(row);
  const friendIds = new Set([...(following.data ?? []).map((f) => f.followee_id), ...(viewerId ? [viewerId] : [])]);
  const mine = all.find((e) => e.user_id === viewerId);
  return {
    month,
    status,
    pool,
    entry: mine ? { picks: mine.picks, salary_used: mine.salary_used, points: Number(mine.points), rank: mine.rank } : null,
    entrants: all.length,
    board: ranked.slice(0, 100),
    friends: ranked.filter((r) => friendIds.has(r.user_id)),
  };
}

/** Another player's lineup (only once lineups are locked). */
export async function getEntryPicks(month: string, userId: string): Promise<PickInput[] | null> {
  if (challengeStatus(month) === "open") return null;
  const { data } = await createAdminClient().from("challenge_entries").select("picks").eq("month", month).eq("user_id", userId).maybeSingle();
  return (data?.picks as unknown as PickInput[]) ?? null;
}

// ── Scoring ─────────────────────────────────────────────────────────────────

/** Re-scores a month: real stats for every pool movie (and talent movie), then entries and ranks. */
export async function scoreChallenge(month: string, opts: { refresh?: boolean } = { refresh: true }): Promise<{ items: number; entries: number }> {
  const admin = createAdminClient();
  const { data: pool } = await admin.from("challenge_pool").select("item_key, kind, movie_id, person_id").eq("month", month);
  const items = pool ?? [];
  if (!items.length) return { items: 0, entries: 0 };
  const credits = await talentCredits(admin, month, items.filter((i) => i.person_id).map((i) => i.person_id!));
  const movieIds = [...new Set([...items.filter((i) => i.movie_id).map((i) => i.movie_id!), ...credits.map((c) => c.movie.id)])];
  const today = new Date().toISOString().slice(0, 10);
  if (opts.refresh !== false) {
    const { data: opened } = await admin.from("movies").select("id").in("id", movieIds).lte("release_date", today);
    const ids = (opened ?? []).map((m) => m.id);
    await refreshMovieStats(ids);
    await captureWindowStats(ids);
  }
  const [{ data: current }, { data: frozen }, { data: rel }] = await Promise.all([
    admin.from("movie_stats").select("*").in("movie_id", movieIds),
    admin.from("movie_window_stats").select("*").in("movie_id", movieIds),
    admin.from("movies").select("id, release_date").in("id", movieIds),
  ]);
  const released = new Set((rel ?? []).filter((m) => m.release_date && m.release_date <= today).map((m) => m.id));
  const cur = new Map((current ?? []).map((s) => [s.movie_id, s]));
  const fro = new Map((frozen ?? []).map((s) => [s.movie_id, s]));
  const pts = (movieId: string) => {
    if (!released.has(movieId)) return 0; // nothing scores before it opens
    const f = fro.get(movieId);
    return moviePoints(f ?? cur.get(movieId) ?? null, !!f).total;
  };
  const itemPoints = new Map<string, number>();
  for (const i of items) {
    let p = 0;
    if (i.kind === "movie") p = pts(i.movie_id!);
    else for (const c of credits.filter((c) => c.person_id === i.person_id && c.role === i.kind)) p += talentShare(c.role, c.billing) * pts(c.movie.id);
    itemPoints.set(i.item_key, Math.round(p * 100) / 100);
  }
  await mapLimit(items, 8, async (i) => {
    await admin.from("challenge_pool").update({ points: itemPoints.get(i.item_key) ?? 0 }).eq("month", month).eq("item_key", i.item_key);
    return true;
  });

  const { data: entries } = await admin.from("challenge_entries").select("id, picks").eq("month", month);
  const scored = (entries ?? [])
    .map((e) => ({
      id: e.id,
      points: Math.round((e.picks as unknown as PickInput[]).reduce((n, p) => n + (itemPoints.get(p.key) ?? 0), 0) * 100) / 100,
    }))
    .sort((a, b) => b.points - a.points);
  let rank = 0;
  let prev: number | null = null;
  await mapLimit(
    scored.map((e, i) => {
      if (e.points !== prev) rank = i + 1; // ties share a rank
      prev = e.points;
      return { ...e, rank };
    }),
    8,
    async (e) => {
      await admin.from("challenge_entries").update({ points: e.points, rank: e.rank }).eq("id", e.id);
      return true;
    }
  );
  return { items: items.length, entries: scored.length };
}

/** Daily: build next month's pool, score every month still settling (plus one last pass when it goes final). */
export async function runChallengeJob(now: Date = new Date()): Promise<{ pool: string; scored: string[] }> {
  const thisMonth = monthKey(now);
  const pool = challengeStatus(thisMonth, now) === "open" ? thisMonth : addMonths(thisMonth, 1);
  await ensurePool(pool);
  const scored: string[] = [];
  for (const m of [thisMonth, addMonths(thisMonth, -1), addMonths(thisMonth, -2)]) {
    const st = challengeStatus(m, now);
    if (st === "open") continue;
    const { data } = await createAdminClient().from("challenge_entries").select("id").eq("month", m).limit(1);
    if (st === "final") {
      // One final pass on the day results lock.
      if (finalDate(m) !== now.toISOString().slice(0, 10)) continue;
    }
    if (!data?.length) continue;
    await scoreChallenge(m);
    scored.push(m);
  }
  return { pool, scored };
}
