/**
 * Live 1v1 Arcade matches (Premium). A challenge goes out as a notification; once accepted,
 * both players open the match and play on their own devices. Every move is a guarded update of
 * the match row (version check), and both screens watch that row live. SERVER-ONLY.
 */
import { randomUUID } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { notify } from "@/services/notifications.service";
import { isPremium } from "@/services/premium.service";
import { QUIZ_LENGTH, QUIZ_SECONDS } from "@/utils/quiz";
import { emptyRoster, randomLayout, rosterTotal, seededRandom, spinPool } from "@/utils/goat";
import {
  DUEL_GAME_LABEL,
  DUEL_PICK_GRACE_MS,
  DUEL_PICK_SECONDS,
  INVITE_TTL_MS,
  QUIZ_GAP_MS,
  START_DELAY_MS,
  emptyQuizState,
  quizTotal,
  type DuelGame,
  type DuelMatch,
  type DuelPlayer,
  type DuelState,
  type DuelStatus,
  type GoatDuelState,
  type QuizDuelState,
} from "@/utils/duel";

type Admin = ReturnType<typeof createAdminClient>;
// arcade_matches isn't in the generated types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const raw = (admin: Admin) => admin as unknown as { from: (t: string) => any };

interface Row {
  id: string;
  game: DuelGame;
  host_id: string;
  guest_id: string;
  status: DuelStatus;
  seed: string;
  state: DuelState;
  version: number;
  host_score: number | null;
  guest_score: number | null;
  winner_id: string | null;
  created_at: string;
}

async function readRow(id: string, admin: Admin): Promise<Row> {
  const { data } = await raw(admin).from("arcade_matches").select("*").eq("id", id).maybeSingle();
  if (!data) throw new Error("That match is gone.");
  const row = data as Row;
  if (row.status === "pending" && Date.now() - new Date(row.created_at).getTime() > INVITE_TTL_MS) row.status = "expired";
  return row;
}

function seatOf(row: Row, userId: string): 0 | 1 {
  if (row.host_id === userId) return 0;
  if (row.guest_id === userId) return 1;
  throw new Error("This match isn't yours.");
}

/** Read, change, write back only if nobody else moved first (retries a few times). */
async function mutate(id: string, userId: string, fn: (row: Row, seat: 0 | 1, now: number) => Partial<Row> | null): Promise<void> {
  const admin = createAdminClient();
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await readRow(id, admin);
    const seat = seatOf(row, userId);
    const patch = fn(row, seat, Date.now());
    if (!patch) return;
    const { data, error } = await raw(admin)
      .from("arcade_matches")
      .update({ ...patch, version: row.version + 1, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("version", row.version)
      .select("id");
    if (error) throw new Error(error.message);
    if (data?.length) return;
  }
  throw new Error("The match moved on. Try again.");
}

async function players(ids: string[], admin: Admin): Promise<Map<string, DuelPlayer>> {
  const { data } = await admin.from("profiles").select("id, display_name, avatar_url").in("id", ids);
  return new Map((data ?? []).map((p) => [p.id, { id: p.id, name: p.display_name ?? "Critic", avatar: p.avatar_url ?? null }]));
}

export async function getMatch(id: string, userId: string): Promise<DuelMatch> {
  const admin = createAdminClient();
  const row = await readRow(id, admin);
  seatOf(row, userId);
  const ps = await players([row.host_id, row.guest_id], admin);
  const fallback = (pid: string): DuelPlayer => ({ id: pid, name: "Critic", avatar: null });
  return {
    id: row.id,
    game: row.game,
    status: row.status,
    seed: row.seed,
    state: row.state ?? {},
    version: row.version,
    players: [ps.get(row.host_id) ?? fallback(row.host_id), ps.get(row.guest_id) ?? fallback(row.guest_id)],
    scores: [row.host_score === null ? null : Number(row.host_score), row.guest_score === null ? null : Number(row.guest_score)],
    winnerId: row.winner_id,
    createdAt: row.created_at,
    serverNow: Date.now(),
  };
}

/** Premium players you follow: who you can challenge. */
export async function challengeable(userId: string): Promise<DuelPlayer[]> {
  const admin = createAdminClient();
  const { data: f } = await admin.from("follows").select("followee_id").eq("follower_id", userId).limit(1000);
  const ids = (f ?? []).map((x) => x.followee_id);
  if (!ids.length) return [];
  const { data } = await admin.from("profiles").select("id, display_name, avatar_url, is_premium, is_admin").in("id", ids);
  return (data ?? [])
    .filter((p) => p.is_premium || p.is_admin)
    .map((p) => ({ id: p.id, name: p.display_name ?? "Critic", avatar: p.avatar_url ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function createMatch(hostId: string, guestId: string, game: DuelGame): Promise<string> {
  if (hostId === guestId) throw new Error("Challenge someone else.");
  if (!(await isPremium(hostId))) throw new Error("1v1 challenges are part of Premium.");
  if (!(await isPremium(guestId))) throw new Error("They need Premium to play 1v1.");
  const admin = createAdminClient();
  const { data: follows } = await admin.from("follows").select("follower_id").eq("follower_id", hostId).eq("followee_id", guestId).maybeSingle();
  if (!follows) throw new Error("Follow them first, then challenge them.");
  // One open challenge per pair: replace any older one still waiting.
  await raw(admin).from("arcade_matches").update({ status: "cancelled" }).eq("host_id", hostId).eq("guest_id", guestId).eq("status", "pending");
  const id = randomUUID();
  const { error } = await raw(admin)
    .from("arcade_matches")
    .insert({ id, game, host_id: hostId, guest_id: guestId, seed: randomUUID(), state: {} });
  if (error) throw new Error(error.message);
  const ps = await players([hostId], admin);
  await notify(
    {
      userId: guestId,
      kind: "duel_invite",
      title: `${ps.get(hostId)?.name ?? "Someone"} challenged you to a ${DUEL_GAME_LABEL[game]}`,
      body: "Tap to accept and play live, 1v1.",
      href: `/arcade/duel/${id}`,
      dedupeKey: `duel:${id}`,
    },
    admin,
  );
  return id;
}

export async function respond(id: string, userId: string, accept: boolean): Promise<void> {
  let host = "";
  let game: DuelGame = "quiz";
  await mutate(id, userId, (row, seat) => {
    if (seat !== 1) throw new Error("Only the person challenged can answer.");
    if (row.status !== "pending") throw new Error(row.status === "expired" ? "This challenge expired." : "This challenge was already answered.");
    host = row.host_id;
    game = row.game;
    return accept
      ? { status: "active", state: row.game === "quiz" ? emptyQuizState() : ({ kind: "goat", ready: [false, false], started: false } as unknown as GoatDuelState) }
      : { status: "declined" };
  });
  const admin = createAdminClient();
  const ps = await players([userId], admin);
  const name = ps.get(userId)?.name ?? "Your opponent";
  await notify(
    accept
      ? { userId: host, kind: "duel_accept", title: `${name} accepted your ${DUEL_GAME_LABEL[game]}`, body: "They're waiting. Jump in.", href: `/arcade/duel/${id}`, dedupeKey: `duel-accept:${id}` }
      : { userId: host, kind: "duel_decline", title: `${name} passed on your ${DUEL_GAME_LABEL[game]}`, href: `/arcade/duel/${id}`, dedupeKey: `duel-decline:${id}` },
    admin,
  );
}

export async function cancelMatch(id: string, userId: string): Promise<void> {
  await mutate(id, userId, (row) => (row.status === "pending" || row.status === "active" ? { status: "cancelled" } : null));
}

function goatStart(seed: string, now: number): Partial<GoatDuelState> {
  const layout = randomLayout(seededRandom(`${seed}-layout`));
  const rosters = [emptyRoster(layout), emptyRoster(layout)];
  const pool = spinPool(seededRandom(`${seed}-p0`), rosters[0], new Set());
  return { started: true, rosters, turn: 0, pool, rerolls: [1, 1], lastPick: null, usedPools: [pool.label], best: [[], []], turnAt: now + START_DELAY_MS };
}

/** A player opened the match. When both have, the game starts a few seconds later. */
export async function markReady(id: string, userId: string): Promise<void> {
  await mutate(id, userId, (row, seat, now) => {
    if (row.status !== "active") return null;
    const s = row.state as QuizDuelState | GoatDuelState;
    if (!s?.ready || s.ready[seat]) return null;
    const ready: [boolean, boolean] = seat === 0 ? [true, s.ready[1]] : [s.ready[0], true];
    const both = ready[0] && ready[1];
    if (s.kind === "quiz") return { state: { ...s, ready, ...(both && s.q < 0 ? { q: 0, qStart: now + START_DELAY_MS } : {}) } };
    return { state: { ...s, ready, ...(both && !s.started ? goatStart(row.seed, now) : {}) } as GoatDuelState };
  });
}

function finishQuiz(s: QuizDuelState): Partial<Row> {
  const a = quizTotal(s.answers[0]);
  const b = quizTotal(s.answers[1]);
  return { status: "done", host_score: a, guest_score: b };
}

function advanceQuiz(row: Row, s: QuizDuelState, now: number): Partial<Row> {
  const next = { ...s, q: s.q + 1, qStart: now + QUIZ_GAP_MS };
  if (next.q >= QUIZ_LENGTH) {
    const done = finishQuiz(next);
    return { ...done, state: next, winner_id: done.host_score === done.guest_score ? null : (done.host_score! > done.guest_score! ? row.host_id : row.guest_id) };
  }
  return { state: next };
}

export async function quizAnswer(id: string, userId: string, q: number, answer: string | null, ok: boolean, ms: number): Promise<void> {
  await mutate(id, userId, (row, seat, now) => {
    const s = row.state as QuizDuelState;
    if (row.status !== "active" || s.kind !== "quiz" || s.q !== q || now < s.qStart - 500) return null;
    if (s.answers[seat][q]) return null;
    // Server time decides how long it took (the client's number only if it's close).
    const took = Math.min(QUIZ_SECONDS * 1000, Math.max(0, now - s.qStart));
    const used = Math.abs(took - ms) < 1500 ? ms : took;
    const answers = [s.answers[0].slice(), s.answers[1].slice()] as QuizDuelState["answers"];
    answers[seat][q] = { a: answer, ok: !!answer && ok, ms: used };
    const next = { ...s, answers };
    return answers[0][q] && answers[1][q] ? advanceQuiz(row, next, now) : { state: next };
  });
}

/** Either player can close a question once its clock has run out (a missing answer = a miss). */
export async function quizTimeout(id: string, userId: string, q: number): Promise<void> {
  await mutate(id, userId, (row, _seat, now) => {
    const s = row.state as QuizDuelState;
    if (row.status !== "active" || s.kind !== "quiz" || s.q !== q) return null;
    if (now < s.qStart + QUIZ_SECONDS * 1000 + 400) return null;
    const answers = [s.answers[0].slice(), s.answers[1].slice()] as QuizDuelState["answers"];
    for (const i of [0, 1]) answers[i][q] = answers[i][q] ?? { a: null, ok: false, ms: QUIZ_SECONDS * 1000 };
    return advanceQuiz(row, { ...s, answers }, now);
  });
}

/**
 * A GOAT pick or re-spin: the player whose turn it is sends the whole draft after their move
 * (picks and spins happen on their screen). If a player goes quiet past the clock, the other
 * player's screen makes the auto-pick for them.
 */
export async function goatMove(id: string, userId: string, version: number, next: Pick<GoatDuelState, "rosters" | "turn" | "pool" | "rerolls" | "lastPick" | "usedPools" | "best">): Promise<{ stale?: boolean }> {
  let stale = false;
  await mutate(id, userId, (row, seat, now) => {
    const s = row.state as GoatDuelState;
    if (row.status !== "active" || s.kind !== "goat" || !s.started) return null;
    if (row.version !== version) {
      stale = true;
      return null;
    }
    const overdue = now > s.turnAt + DUEL_PICK_SECONDS * 1000 + DUEL_PICK_GRACE_MS;
    if (s.turn !== seat && !overdue) throw new Error("It's not your pick.");
    // Shape check: same roster spots, nothing removed.
    const keys = Object.keys(s.rosters[0]).sort().join();
    if (next.rosters?.length !== 2 || next.rosters.some((r) => Object.keys(r).sort().join() !== keys)) throw new Error("That draft doesn't match.");
    const filled = (rs: GoatDuelState["rosters"]) => rs.flatMap((r) => Object.values(r)).filter(Boolean).length;
    const before = filled(s.rosters);
    const after = filled(next.rosters);
    if (after < before || after > before + 1) throw new Error("That draft doesn't match.");
    const state: GoatDuelState = { ...s, ...next, turn: next.turn === 1 ? 1 : 0, turnAt: now };
    if (after === Object.keys(s.rosters[0]).length * 2) {
      const a = rosterTotal(next.rosters[0]);
      const b = rosterTotal(next.rosters[1]);
      return { state: { ...state, pool: null }, status: "done", host_score: a, guest_score: b, winner_id: a === b ? null : a > b ? row.host_id : row.guest_id };
    }
    return { state };
  });
  return stale ? { stale } : {};
}

/** A new match against the same opponent (the person asking hosts). */
export async function rematch(id: string, userId: string): Promise<string> {
  const admin = createAdminClient();
  const row = await readRow(id, admin);
  const seat = seatOf(row, userId);
  const other = seat === 0 ? row.guest_id : row.host_id;
  // A rematch doesn't need a follow-back: you just played them.
  if (!(await isPremium(userId)) || !(await isPremium(other))) throw new Error("Both players need Premium for 1v1.");
  await raw(admin).from("arcade_matches").update({ status: "cancelled" }).eq("host_id", userId).eq("guest_id", other).eq("status", "pending");
  const newId = randomUUID();
  const { error } = await raw(admin).from("arcade_matches").insert({ id: newId, game: row.game, host_id: userId, guest_id: other, seed: randomUUID(), state: {} });
  if (error) throw new Error(error.message);
  const ps = await players([userId], admin);
  await notify({ userId: other, kind: "duel_invite", title: `${ps.get(userId)?.name ?? "Your opponent"} wants a rematch: ${DUEL_GAME_LABEL[row.game]}`, body: "Tap to accept and play live.", href: `/arcade/duel/${newId}`, dedupeKey: `duel:${newId}` }, admin);
  return newId;
}
