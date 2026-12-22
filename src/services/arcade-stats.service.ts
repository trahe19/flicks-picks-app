/**
 * Arcade stats: Monthly Challenge practice (Premium, unlimited past months), Daily GOAT
 * results, and the accuracy numbers on profiles. SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { ensurePool, scoreChallenge } from "@/services/challenge.service";
import { addMonths, bestLineup, challengeStatus, lineupAccuracy, monthKey, validateLineup, SLOTS, type ChallengeKind, type PickInput } from "@/utils/challenge";
import { getPredictor } from "@/services/predictions.service";

const PRACTICE_OLDEST = "2015-01";
const MIN_SCORED_MOVIES = 10;

type PoolRow = { item_key: string; kind: ChallengeKind; salary: number; points: number; movie_id: string | null };

async function poolRows(month: string): Promise<PoolRow[]> {
  const { data } = await createAdminClient().from("challenge_pool").select("item_key, kind, salary, points, movie_id").eq("month", month);
  return ((data ?? []) as PoolRow[]).map((r) => ({ ...r, points: Number(r.points) }));
}

/** Make sure a past month has a pool and real points. Returns false if it can't be played. */
export async function readyMonth(month: string): Promise<boolean> {
  if (challengeStatus(month) !== "final") return false;
  await ensurePool(month);
  let rows = await poolRows(month);
  if (rows.filter((r) => r.kind === "movie").length < MIN_SCORED_MOVIES) return false;
  if (!rows.some((r) => r.points !== 0)) {
    // Score from stats we already have first; only fetch fresh numbers if that isn't enough
    // (the movie-data source has a daily limit).
    await scoreChallenge(month, { refresh: false });
    rows = await poolRows(month);
    if (rows.filter((r) => r.kind === "movie" && r.points !== 0).length < MIN_SCORED_MOVIES) {
      await scoreChallenge(month, { refresh: true });
      rows = await poolRows(month);
    }
  }
  return rows.filter((r) => r.kind === "movie" && r.points !== 0).length >= MIN_SCORED_MOVIES;
}

/**
 * A random finished month (since 2015) that's ready to play: months whose movies already
 * have box office and reviews on file come first (no waiting on the data source).
 */
export async function randomPracticeMonth(avoid?: string): Promise<string | null> {
  const last = addMonths(monthKey(new Date()), -2);
  const { data } = await createAdminClient()
    .from("movies")
    .select("release_date")
    .not("fantasy_points", "is", null)
    .eq("original_language", "en")
    .gte("release_date", `${PRACTICE_OLDEST}-01`)
    .lte("release_date", `${last}-31`)
    .order("release_date", { ascending: false })
    .limit(5000);
  const perMonth = new Map<string, number>();
  for (const r of data ?? []) if (r.release_date) perMonth.set(r.release_date.slice(0, 7), (perMonth.get(r.release_date.slice(0, 7)) ?? 0) + 1);
  // Well-covered months only (most of the month's movies already scored).
  const ready = [...perMonth.entries()].filter(([m, n]) => n >= 20 && m !== avoid && challengeStatus(m) === "final").map(([m]) => m);
  for (let tries = 0; tries < 4 && ready.length; tries++) {
    const i = Math.floor(Math.random() * ready.length);
    const m = ready.splice(i, 1)[0];
    if (await readyMonth(m)) return m;
  }
  return null;
}

export interface PracticeResult {
  points: number;
  best: number;
  accuracy: number;
  bestKeys: string[];
  itemPoints: Record<string, number>;
}

/** Score a practice lineup against the month's best possible lineup and save the round. */
export async function submitPractice(userId: string, month: string, picks: PickInput[]): Promise<PracticeResult> {
  if (challengeStatus(month) !== "final") throw new Error("Practice uses finished months only.");
  const rows = await poolRows(month);
  const byKey = new Map(rows.map((r) => [r.item_key, r]));
  const err = validateLineup(picks, (k) => byKey.get(k)?.salary);
  if (err) throw new Error(err);
  const clean = SLOTS.map((s) => ({ slot: s.key, key: picks.find((p) => p.slot === s.key)!.key }));
  const points = Math.round(clean.reduce((n, p) => n + (byKey.get(p.key)?.points ?? 0), 0) * 100) / 100;
  const best = bestLineup(rows.map((r) => ({ key: r.item_key, kind: r.kind, salary: r.salary, points: r.points })));
  const accuracy = lineupAccuracy(points, best.points);
  await createAdminClient().from("arcade_results").insert({ user_id: userId, game: "monthly_practice", round_key: month, score: points, max_score: best.points, accuracy, picks: clean });
  return { points, best: best.points, accuracy, bestKeys: best.keys, itemPoints: Object.fromEntries(rows.map((r) => [r.item_key, r.points])) };
}

/** Keep the day's best Daily GOAT Draft score. */
export async function recordGoatDaily(userId: string, day: string, score: number): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(score) || score < 0 || score > 5000) return;
  const admin = createAdminClient();
  const { data: prev } = await admin.from("arcade_results").select("id, score").eq("user_id", userId).eq("game", "goat_daily").eq("round_key", day).maybeSingle();
  if (prev && Number(prev.score) >= score) return;
  if (prev) await admin.from("arcade_results").update({ score }).eq("id", prev.id);
  else await admin.from("arcade_results").insert({ user_id: userId, game: "goat_daily", round_key: day, score });
}

export interface ArcadeStats {
  monthly: { accuracy: number | null; entries: number; practiceAccuracy: number | null; practiceRounds: number };
  goat: { best: number | null; average: number | null; days: number };
  boxOffice: { accuracy: number | null; calls: number; scored: number; rank: number | null; players: number };
}

const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);

export async function getArcadeStats(userId: string): Promise<ArcadeStats> {
  const admin = createAdminClient();
  const [{ data: results }, { data: entries }, calls] = await Promise.all([
    admin.from("arcade_results").select("game, score, accuracy").eq("user_id", userId).limit(2000),
    admin.from("challenge_entries").select("month, points").eq("user_id", userId),
    getPredictor(userId).catch(() => null),
  ]);
  const practice = (results ?? []).filter((r) => r.game === "monthly_practice");
  const goat = (results ?? []).filter((r) => r.game === "goat_daily").map((r) => Number(r.score));

  // Real Monthly Challenge entries in finished months, as a % of that month's best lineup.
  const real: number[] = [];
  for (const e of (entries ?? []).filter((x) => challengeStatus(x.month) === "final")) {
    const rows = await poolRows(e.month);
    const best = bestLineup(rows.map((r) => ({ key: r.item_key, kind: r.kind, salary: r.salary, points: r.points })));
    real.push(lineupAccuracy(Number(e.points), best.points));
  }

  return {
    monthly: { accuracy: avg(real), entries: real.length, practiceAccuracy: avg(practice.map((r) => Number(r.accuracy))), practiceRounds: practice.length },
    goat: { best: goat.length ? Math.max(...goat) : null, average: avg(goat), days: goat.length },
    boxOffice: calls
      ? { accuracy: calls.stats.average ?? null, calls: calls.stats.calls, scored: calls.stats.scored, rank: calls.rank, players: calls.players }
      : { accuracy: null, calls: 0, scored: 0, rank: null, players: 0 },
  };
}
