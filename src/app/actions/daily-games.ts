"use server";

import { createClient } from "@/lib/supabase/server";
import { framesAnswer, framesPractice, gridAnswers, gridFor, gridFromKeys, hasStat, hiloChain, movieLabel, type HiloStep } from "@/utils/daily-games";
import { dailyPuzzle, getArcadePool, type ArcadeMovie } from "@/services/arcade-pool.service";
import { getFramesStills } from "@/services/frames.service";
import { easternDay } from "@/utils/streak";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const SEED = /^[a-z0-9:-]{4,40}$/i;
/** Only today's (or yesterday's, around midnight) daily can be played. */
const playable = (day: string) => DAY.test(day) && (day === easternDay() || day === easternDay(-1));

async function find(id: string): Promise<ArcadeMovie | null> {
  return (await getArcadePool()).find((m) => m.id === id) ?? null;
}

// ── Frame by Frame ──────────────────────────────────────────────────────────

/** Today's movie and stills, saved on first open so it never changes during the day. */
export async function framesDaily(day: string): Promise<{ id: string; stills: string[] }> {
  return dailyPuzzle(
    "frames",
    day,
    async () => {
      const m = framesAnswer(day, await getArcadePool());
      return { id: m.id, stills: await getFramesStills(m.id, m.tmdbId).catch(() => []) };
    },
    (p) => p.stills.length > 0,
  );
}

async function framesTarget(day: string, practiceSeed?: string): Promise<string | null> {
  if (practiceSeed) return SEED.test(practiceSeed) ? framesPractice(practiceSeed, day, await getArcadePool()).id : null;
  return playable(day) ? (await framesDaily(day)).id : null;
}

/** Is this guess right? (Checked here, so the answer never sits in the page.) */
export async function framesGuessAction(day: string, guessId: string, practiceSeed?: string): Promise<{ correct: boolean }> {
  return { correct: (await framesTarget(day, practiceSeed)) === guessId };
}

/** The answer, once you've got it or run out of tries. */
export async function framesRevealAction(day: string, practiceSeed?: string): Promise<{ id: string; label: string; poster: string | null; director: string; lead: string } | null> {
  const id = await framesTarget(day, practiceSeed);
  const m = id ? await find(id) : null;
  return m ? { id: m.id, label: movieLabel(m), poster: m.poster, director: m.director, lead: m.lead } : null;
}

/** Practice: a new movie's stills. */
export async function framesPracticeAction(day: string, seed: string): Promise<string[]> {
  if (!DAY.test(day) || !SEED.test(seed)) return [];
  const m = framesPractice(seed, day, await getArcadePool());
  return getFramesStills(m.id, m.tmdbId);
}

// ── Higher or Lower ─────────────────────────────────────────────────────────

export interface HiloMovie { id: string; title: string; year: number; adj: number; rt: number; poster: string | null }
export interface HiloRun { steps: HiloStep[]; movies: Record<string, HiloMovie> }

async function buildRun(seed: string): Promise<HiloRun> {
  const pool = await getArcadePool();
  const steps = hiloChain(seed, 60, pool);
  const need = new Set(steps.flatMap((s) => [s.a, s.b]));
  const movies: Record<string, HiloMovie> = {};
  for (const m of pool) if (need.has(m.id)) movies[m.id] = { id: m.id, title: m.title, year: m.year, adj: m.adj, rt: m.rt, poster: m.poster };
  return { steps, movies };
}

/** Today's run, saved on first open. */
export async function hiloDaily(day: string): Promise<HiloRun> {
  return dailyPuzzle("hilo", day, () => buildRun(day), (r) => r.steps.length > 0);
}

/** Practice: a fresh run. */
export async function hiloRunAction(seed: string): Promise<HiloRun> {
  return SEED.test(seed) ? buildRun(seed) : { steps: [], movies: {} };
}

// ── Movie Grid ──────────────────────────────────────────────────────────────

export interface GridKeys { rows: string[]; cols: string[] }

/** Today's grid, saved on first open. */
export async function gridDaily(day: string): Promise<GridKeys> {
  return dailyPuzzle("grid", day, async () => {
    const g = gridFor(day, await getArcadePool());
    return { rows: g.rows.map((r) => r.key), cols: g.cols.map((c) => c.key) };
  });
}

/** Practice: a new grid. */
export async function gridPracticeAction(seed: string): Promise<GridKeys | null> {
  if (!SEED.test(seed)) return null;
  const g = gridFor(`practice:${seed}`, await getArcadePool());
  return { rows: g.rows.map((r) => r.key), cols: g.cols.map((c) => c.key) };
}

async function gridKeys(day: string, practice?: GridKeys): Promise<GridKeys | null> {
  if (practice) return practice;
  return playable(day) ? gridDaily(day) : null;
}

/** Does this movie fit the square? */
export async function gridGuessAction(
  day: string,
  cell: string,
  movieId: string,
  practice?: GridKeys,
): Promise<{ correct: boolean; poster: string | null; title: string; missing?: boolean }> {
  const keys = await gridKeys(day, practice);
  const m = await find(movieId);
  if (!keys || !m || !/^[0-2][0-2]$/.test(cell)) return { correct: false, poster: null, title: "" };
  const g = gridFromKeys(keys.rows, keys.cols);
  const row = g.rows[+cell[0]];
  const col = g.cols[+cell[1]];
  if (!row || !col) return { correct: false, poster: null, title: "" };
  const correct = row.test(m) && col.test(m);
  // A catalog movie whose scores aren't loaded yet: say so instead of a flat "doesn't fit".
  const missing = !correct && ![row, col].every((c) => hasStat(m, c));
  return { correct, poster: m.poster, title: m.title, missing };
}

/** Every square's answers, after the game. */
export async function gridAnswersAction(day: string, practice?: GridKeys): Promise<Array<{ cell: string; titles: string[]; total: number }>> {
  const keys = await gridKeys(day, practice);
  if (!keys) return [];
  const pool = await getArcadePool();
  const g = gridFromKeys(keys.rows, keys.cols);
  return g.rows.flatMap((row, r) =>
    g.cols.map((col, c) => {
      // Best-known first: the curated list, then by box office.
      const all = gridAnswers(pool, row, col).sort((a, b) => Number(b.id.startsWith("db-") ? 0 : 1) - Number(a.id.startsWith("db-") ? 0 : 1) || b.adj - a.adj);
      return { cell: `${r}${c}`, titles: all.slice(0, 6).map((m) => m.title), total: all.length };
    }),
  );
}

/** How rare each of your picks was today. */
export async function gridRarityAction(day: string, picks: Record<string, string>): Promise<{ players: number; pct: Record<string, number> }> {
  if (!DAY.test(day)) return { players: 0, pct: {} };
  const { gridRarity } = await import("@/services/arcade-stats.service");
  return gridRarity(day, picks).catch(() => ({ players: 0, pct: {} }));
}

// ── Results ─────────────────────────────────────────────────────────────────

/** Daily result for the profile stats (signed-in players; the first finish of the day counts). */
export async function recordDailyGameAction(game: "frames_daily" | "grid_daily" | "hilo_daily", day: string, score: number, picks?: unknown): Promise<void> {
  if (!playable(day) || !Number.isFinite(score) || score < 0 || score > 1000) return;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const { recordDailyGame } = await import("@/services/arcade-stats.service");
  await recordDailyGame(user.id, game, day, score, picks).catch(() => {});
}

/** Which dailies you've finished today on your account (any device). Empty when signed out. */
export async function playedTodayAction(): Promise<string[]> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const { data } = await createAdminClient()
    .from("arcade_results")
    .select("game")
    .eq("user_id", user.id)
    .eq("round_key", easternDay())
    .in("game", ["goat_daily", "quiz_daily", "frames_daily", "grid_daily", "hilo_daily"] as never);
  return (data ?? []).map((r) => String(r.game).replace("_daily", ""));
}
