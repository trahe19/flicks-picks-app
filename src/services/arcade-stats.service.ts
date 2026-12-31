/**
 * Arcade stats: Monthly Challenge practice (Premium, unlimited past months), Daily GOAT
 * results, and the accuracy numbers on profiles. SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { ensurePool, scoreChallenge } from "@/services/challenge.service";
import { addMonths, bestLineup, challengeStatus, lineupAccuracy, monthKey, validateLineup, SLOTS, type ChallengeKind, type PickInput } from "@/utils/challenge";
import { getPredictor, getLeaderboard } from "@/services/predictions.service";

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

/** Days this person played a daily Arcade game (GOAT Draft or Movie Quiz), for the streak. */
export async function getPlayedDays(userId: string): Promise<string[]> {
  const { data } = await createAdminClient()
    .from("arcade_results")
    .select("round_key")
    .eq("user_id", userId)
    .in("game", ["goat_daily", "quiz_daily", "frames_daily", "grid_daily", "hilo_daily"] as never)
    .order("round_key", { ascending: false })
    .limit(400);
  return [...new Set((data ?? []).map((r) => r.round_key as string))];
}

/** Keep the day's best Daily GOAT Draft score (with its accuracy: your points vs the best pick each spin offered). */
export async function recordGoatDaily(userId: string, day: string, score: number, roster?: Record<string, string | null>, accuracy?: number | null): Promise<void> {
  const acc = typeof accuracy === "number" && Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= 100 ? Math.round(accuracy) : null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(score) || score < 0 || score > 5000) return;
  // The team (slot → movie id or person key), for the Lobby post's picture. Small and shape-checked.
  const picks =
    roster && Object.keys(roster).length <= 12 && Object.entries(roster).every(([k, v]) => k.length <= 12 && (v === null || (typeof v === "string" && v.length <= 120)))
      ? roster
      : null;
  const admin = createAdminClient();
  const { data: prev } = await admin.from("arcade_results").select("id, score").eq("user_id", userId).eq("game", "goat_daily").eq("round_key", day).maybeSingle();
  if (prev && Number(prev.score) >= score) return;
  if (prev) await admin.from("arcade_results").update({ score, picks, accuracy: acc }).eq("id", prev.id);
  else await admin.from("arcade_results").insert({ user_id: userId, game: "goat_daily", round_key: day, score, picks, accuracy: acc });
}

/** Keep the day's Movie Quiz score (out of 10). */
export async function recordQuizDaily(userId: string, day: string, score: number): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isInteger(score) || score < 0 || score > 10) return;
  const admin = createAdminClient();
  const { data: prev } = await admin.from("arcade_results").select("id").eq("user_id", userId).eq("game", "quiz_daily").eq("round_key", day).maybeSingle();
  if (prev) return; // one play a day
  await admin.from("arcade_results").insert({ user_id: userId, game: "quiz_daily", round_key: day, score, max_score: 10, accuracy: score * 10 });
}

/** Your saved Movie Quiz score for a day (null if you haven't finished it). */
export async function getQuizDaily(userId: string, day: string): Promise<number | null> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const admin = createAdminClient();
  const { data } = await admin.from("arcade_results").select("score").eq("user_id", userId).eq("game", "quiz_daily").eq("round_key", day).maybeSingle();
  return data ? Number(data.score) : null;
}

export interface ArcadeStats {
  monthly: { accuracy: number | null; entries: number; practiceAccuracy: number | null; practiceRounds: number };
  goat: { best: number | null; average: number | null; days: number; accuracy: number | null; accuracyDays: number };
  quiz: { accuracy: number | null; days: number };
  boxOffice: { accuracy: number | null; calls: number; scored: number; rank: number | null; players: number };
  frames: { played: number; winPct: number | null; avgGuesses: number | null };
  grid: { played: number; avgSquares: number | null };
  hilo: { played: number; best: number | null; avg: number | null };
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
  const goatRows = (results ?? []).filter((r) => r.game === "goat_daily");
  const goat = goatRows.map((r) => Number(r.score));
  const goatAcc = goatRows.filter((r) => r.accuracy !== null).map((r) => Number(r.accuracy));
  const quiz = (results ?? []).filter((r) => r.game === "quiz_daily").map((r) => Number(r.accuracy));
  const of = (g: string) => (results ?? []).filter((r) => (r.game as string) === g).map((r) => Number(r.score));
  const frames = of("frames_daily");
  const framesWon = frames.filter((x) => x > 0);
  const grid = of("grid_daily");
  const hilo = of("hilo_daily");

  // Real Monthly Challenge entries in finished months, as a % of that month's best lineup.
  const real: number[] = [];
  for (const e of (entries ?? []).filter((x) => challengeStatus(x.month) === "final")) {
    const rows = await poolRows(e.month);
    const best = bestLineup(rows.map((r) => ({ key: r.item_key, kind: r.kind, salary: r.salary, points: r.points })));
    real.push(lineupAccuracy(Number(e.points), best.points));
  }

  return {
    monthly: { accuracy: avg(real), entries: real.length, practiceAccuracy: avg(practice.map((r) => Number(r.accuracy))), practiceRounds: practice.length },
    goat: { best: goat.length ? Math.max(...goat) : null, average: avg(goat), days: goat.length, accuracy: avg(goatAcc), accuracyDays: goatAcc.length },
    quiz: { accuracy: avg(quiz), days: quiz.length },
    boxOffice: calls
      ? { accuracy: calls.stats.average ?? null, calls: calls.stats.calls, scored: calls.stats.scored, rank: calls.rank, players: calls.players }
      : { accuracy: null, calls: 0, scored: 0, rank: null, players: 0 },
    frames: { played: frames.length, winPct: frames.length ? Math.round((framesWon.length / frames.length) * 100) : null, avgGuesses: avg(framesWon) },
    grid: { played: grid.length, avgSquares: avg(grid) },
    hilo: { played: hilo.length, best: hilo.length ? Math.max(...hilo) : null, avg: avg(hilo) },
  };
}

export type BadgeGame = "monthly" | "goat" | "quiz" | "boxOffice";

/** Plays needed before a player can earn a game's badge (not shown on the site). */
const MIN_PLAYS: Record<BadgeGame, number> = { monthly: 3, goat: 5, quiz: 5, boxOffice: 5 };

/** Top 10% (rounded up, so the best qualified player always gets it), ranked high to low. */
function topTenth(scores: Map<string, number>): Set<string> {
  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  const cut = Math.ceil(ranked.length * 0.1);
  return new Set(ranked.slice(0, cut).map(([id]) => id));
}

function averages(rows: Array<{ user_id: string; v: number }>, min: number): Map<string, number> {
  const by = new Map<string, number[]>();
  for (const r of rows) if (Number.isFinite(r.v)) by.set(r.user_id, [...(by.get(r.user_id) ?? []), r.v]);
  const out = new Map<string, number>();
  for (const [id, vs] of by) if (vs.length >= min) out.set(id, vs.reduce((a, b) => a + b, 0) / vs.length);
  return out;
}

/** Which Arcade games this player is in the top 10% of (among players with enough plays). */
export async function getArcadeBadges(userId: string): Promise<BadgeGame[]> {
  const admin = createAdminClient();
  const [{ data: results }, { data: entries }, board] = await Promise.all([
    admin.from("arcade_results").select("user_id, game, score, accuracy").limit(50000),
    admin.from("challenge_entries").select("user_id, month, points").limit(20000),
    getLeaderboard(null, 1).catch(() => null),
  ]);
  const rows = results ?? [];
  const of = (game: string, field: "score" | "accuracy") =>
    rows.filter((r) => r.game === game).map((r) => ({ user_id: r.user_id as string, v: Number(r[field]) }));

  // Real Monthly Challenge: % of each finished month's best lineup.
  const bestByMonth = new Map<string, number>();
  const monthly: Array<{ user_id: string; v: number }> = [];
  for (const e of (entries ?? []).filter((x) => challengeStatus(x.month) === "final")) {
    if (!bestByMonth.has(e.month)) {
      const pool = await poolRows(e.month);
      bestByMonth.set(e.month, bestLineup(pool.map((r) => ({ key: r.item_key, kind: r.kind, salary: r.salary, points: r.points }))).points);
    }
    monthly.push({ user_id: e.user_id as string, v: lineupAccuracy(Number(e.points), bestByMonth.get(e.month)!) });
  }

  // Box Office Calls: the existing leaderboard order (rating), among players with enough scored calls.
  const box = new Map<string, number>();
  const all = board ? (await getLeaderboard(null, board.players)).rows : [];
  all.filter((r) => r.scored >= MIN_PLAYS.boxOffice).forEach((r, i) => box.set(r.user_id, -i));

  const boards: Record<BadgeGame, Map<string, number>> = {
    monthly: averages(monthly, MIN_PLAYS.monthly),
    goat: averages(of("goat_daily", "accuracy"), MIN_PLAYS.goat),
    quiz: averages(of("quiz_daily", "accuracy"), MIN_PLAYS.quiz),
    boxOffice: box,
  };
  return (Object.keys(boards) as BadgeGame[]).filter((g) => topTenth(boards[g]).has(userId));
}

export type ShareGame = "quiz_daily" | "goat_daily" | "monthly_practice" | "frames_daily" | "grid_daily" | "hilo_daily" | "box_office" | "oscar_ballot";

/**
 * Share a finished Arcade round to the Lobby. The score comes from the saved result (not the
 * browser), so posts can't be faked. One post per round.
 */
/** The headline, detail and score a share shows, from what the server saved (never the browser). */
async function shareContent(userId: string, game: ShareGame, roundKey: string, detail?: string | null): Promise<{ headline: string; detail: string | null; score: number | null }> {
  const admin = createAdminClient();
  const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

  if (game === "box_office") {
    const p = await getPredictor(userId);
    if (!p.stats.scored) throw new Error("Your calls haven't been scored yet. Share once an opening weekend is in.");
    const acc = (p.stats.average ?? 0).toFixed(1);
    return {
      headline: `Calling box office openings at ${acc}% accuracy`,
      detail: [plural(p.stats.scored, "scored call"), p.rank ? `#${p.rank} of ${p.players}` : ""].filter(Boolean).join(" · "),
      score: p.stats.average ?? null,
    };
  }
  if (game === "oscar_ballot") {
    const season = Number(roundKey);
    const { ballotLeaderboard } = await import("@/services/ballots.service");
    const [{ count: picked }, { count: decided }, board] = await Promise.all([
      admin.from("oscar_ballots").select("category", { count: "exact", head: true }).eq("user_id", userId).eq("season_year", season),
      admin.from("award_results").select("id", { count: "exact", head: true }).eq("season_year", season).eq("show", "oscars").eq("won", true),
      ballotLeaderboard(season, userId),
    ]);
    if (!picked) throw new Error("Make your ballot picks first.");
    const me = board.find((b) => b.isMe);
    if (!decided) return { headline: `Made my awards picks in ${plural(picked, "category")}`, detail: `${season + 1} awards season`, score: null };
    return {
      headline: `Called ${me?.correct ?? 0} of ${decided} winners on the ballot`,
      detail: [`${me?.points ?? 0} points`, me ? `#${me.rank} of ${board.length}` : ""].filter(Boolean).join(" · "),
      score: me?.points ?? 0,
    };
  }

  const { data: res } = await admin
    .from("arcade_results")
    .select("score, accuracy, round_key, picks")
    .eq("user_id", userId)
    .eq("game", game as never)
    .eq("round_key", roundKey)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!res) throw new Error("Finish the round first (and be signed in) to share it.");
  const score = Number(res.score);
  switch (game) {
    case "quiz_daily":
      return { headline: `Scored ${score}/10 on the Movie Quiz (${day(roundKey)})`, detail: detail ?? null, score };
    case "goat_daily":
      return { headline: `Drafted a ${Math.round(score)}-point GOAT team (${day(roundKey)})`, detail: detail ?? null, score };
    case "monthly_practice":
      return { headline: `Hit ${Number(res.accuracy)}% of the best lineup in ${monthLabelOf(roundKey)} practice`, detail: detail ?? null, score };
    case "frames_daily":
      // Squares for the guesses it took, no title (friends may not have played yet).
      return {
        headline: score > 0 ? `Named the Frame by Frame movie in ${plural(score, "guess")} (${day(roundKey)})` : `Stumped by Frame by Frame (${day(roundKey)})`,
        detail: score > 0 ? `${"○".repeat(score - 1)}●${"·".repeat(6 - score)}` : "○○○○○○",
        score,
      };
    case "grid_daily": {
      // Which squares got filled, row by row, no answers.
      const picks = (res.picks ?? {}) as Record<string, string>;
      const rows = [0, 1, 2].map((r) => [0, 1, 2].map((c) => (picks[`${r}${c}`] ? "●" : "○")).join("")).join("  ");
      return { headline: `Filled ${score} of 9 on the Movie Grid (${day(roundKey)})`, detail: rows, score };
    }
    case "hilo_daily":
      return { headline: `Ran a streak of ${score} on Higher or Lower (${day(roundKey)})`, detail: null, score };
  }
}

export async function shareArcade(userId: string, game: ShareGame, roundKey: string, detail?: string | null): Promise<string> {
  const c = await shareContent(userId, game, roundKey, detail);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = createAdminClient() as unknown as { from: (t: string) => any };
  const { data, error } = await db
    .from("lobby_posts")
    .upsert({ user_id: userId, game, round_key: roundKey, headline: c.headline, detail: c.detail?.slice(0, 120) || null, score: c.score }, { onConflict: "user_id,game,round_key" })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

function monthLabelOf(m: string): string {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, 1, 12)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

/**
 * The three quick dailies (Frame by Frame, Movie Grid, Higher or Lower): the day's first finish
 * counts. Frame by Frame scores the guesses it took (0 = missed); Movie Grid, squares filled;
 * Higher or Lower, the streak.
 */
export async function recordDailyGame(userId: string, game: "frames_daily" | "grid_daily" | "hilo_daily", day: string, score: number, picks?: unknown): Promise<void> {
  const admin = createAdminClient();
  const { data: prev } = await admin.from("arcade_results").select("id").eq("user_id", userId).eq("game", game as never).eq("round_key", day).maybeSingle();
  if (prev) return;
  const accuracy = game === "frames_daily" ? (score > 0 ? Math.round(((7 - score) / 6) * 100) : 0) : game === "grid_daily" ? Math.round((score / 9) * 100) : null;
  const safePicks = picks && JSON.stringify(picks).length < 2000 ? picks : null;
  await admin.from("arcade_results").insert({ user_id: userId, game: game as never, round_key: day, score, accuracy, picks: safePicks as never });
}

/** Movie Grid: for each square, the share of the day's players who picked the same movie (lower = rarer). */
export async function gridRarity(day: string, mine: Record<string, string>): Promise<{ players: number; pct: Record<string, number> }> {
  const { data } = await createAdminClient().from("arcade_results").select("picks").eq("game", "grid_daily" as never).eq("round_key", day).limit(5000);
  const rows = (data ?? []).map((r) => (r.picks ?? {}) as Record<string, string>);
  const players = Math.max(1, rows.length);
  const pct: Record<string, number> = {};
  for (const [cell, movie] of Object.entries(mine)) {
    const same = rows.filter((p) => p[cell] === movie).length;
    pct[cell] = Math.round((Math.max(1, same) / players) * 100);
  }
  return { players: rows.length, pct };
}
