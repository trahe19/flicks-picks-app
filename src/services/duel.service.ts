/**
 * Live Arcade matches for 2 to 4 players (Premium). The host invites up to three people; each
 * gets a notification and joins from the match page; the host presses Start once everyone they
 * want is in. Every move is a guarded update of the match row (version check), and every screen
 * watches that row live. SERVER-ONLY.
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
  MAX_PLAYERS,
  QUIZ_GAP_MS,
  START_DELAY_MS,
  emptyQuizState,
  quizTotal,
  winnersOf,
  type DuelGame,
  type DuelMatch,
  type DuelPlayer, type ChallengePerson,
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
  guest_id: string | null;
  /** Seats, host first (null on matches from before groups). */
  player_ids: string[] | null;
  invited_ids: string[] | null;
  declined_ids: string[] | null;
  scores: number[] | null;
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
  // Older 1v1 matches: the guest is seat 1 once they accepted.
  if (!row.player_ids) {
    row.player_ids = row.status === "pending" || !row.guest_id ? [row.host_id] : [row.host_id, row.guest_id];
    row.invited_ids = row.status === "pending" && row.guest_id ? [row.guest_id] : [];
  }
  row.invited_ids ??= [];
  row.declined_ids ??= [];
  return row;
}

/** Your seat, or -1 if you're only invited so far. */
function seatOf(row: Row, userId: string): number {
  const seat = row.player_ids!.indexOf(userId);
  if (seat >= 0) return seat;
  if (row.invited_ids!.includes(userId) || row.declined_ids!.includes(userId)) return -1;
  throw new Error("This match isn't yours.");
}

/** Read, change, write back only if nobody else moved first (retries a few times). */
async function mutate(id: string, userId: string, fn: (row: Row, seat: number, now: number) => Partial<Row> | null): Promise<void> {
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
  const ids = [...row.player_ids!, ...row.invited_ids!, ...row.declined_ids!];
  const ps = await players(ids, admin);
  const get = (pid: string): DuelPlayer => ps.get(pid) ?? { id: pid, name: "Critic", avatar: null };
  const old = row.scores ?? [row.host_score, row.guest_score].filter((x) => x !== null);
  // Who's been nudged already (only matters while people are still being waited on).
  const nudged =
    row.status === "pending" && row.invited_ids!.length
      ? ((await admin.from("notifications").select("user_id").in("dedupe_key", row.invited_ids!.map((uid) => nudgeKey(id, uid)))).data ?? []).map((n) => n.user_id)
      : [];
  return {
    id: row.id,
    game: row.game,
    status: row.status,
    seed: row.seed,
    state: row.state ?? {},
    version: row.version,
    players: row.player_ids!.map(get),
    invited: row.invited_ids!.map(get),
    declined: row.declined_ids!.map(get),
    nudged,
    hostId: row.host_id,
    scores: row.player_ids!.map((_, i) => (old[i] === null || old[i] === undefined ? null : Number(old[i]))),
    winnerId: row.winner_id,
    createdAt: row.created_at,
    serverNow: Date.now(),
  };
}

/**
 * Everyone you follow, for the challenge picker: people you've played lately first, then Premium
 * players A to Z, then the rest (shown, but they need Premium to be invited).
 */
export async function challengeable(userId: string): Promise<ChallengePerson[]> {
  const admin = createAdminClient();
  const [{ data: f }, { data: matches }] = await Promise.all([
    admin
      .from("follows")
      .select("followee:profiles!follows_followee_id_fkey(id, display_name, username, avatar_url, is_premium, is_admin)")
      .eq("follower_id", userId)
      .limit(2000),
    raw(admin).from("arcade_matches").select("player_ids, invited_ids, created_at").contains("player_ids", [userId]).order("created_at", { ascending: false }).limit(40),
  ]);
  type P = { id: string; display_name: string | null; username: string | null; avatar_url: string | null; is_premium: boolean | null; is_admin: boolean | null };
  const people = (f ?? []).map((x) => (Array.isArray(x.followee) ? x.followee[0] : x.followee) as P | null).filter((p): p is P => !!p);
  // Most recent opponent first.
  const recentOrder = new Map<string, number>();
  for (const m of (matches ?? []) as Array<{ player_ids: string[] | null; invited_ids: string[] | null }>)
    for (const pid of [...(m.player_ids ?? []), ...(m.invited_ids ?? [])]) if (pid !== userId && !recentOrder.has(pid)) recentOrder.set(pid, recentOrder.size);
  return people
    .map((p) => ({
      id: p.id,
      name: p.display_name ?? "Critic",
      username: p.username,
      avatar: p.avatar_url ?? null,
      premium: !!(p.is_premium || p.is_admin),
      recent: recentOrder.has(p.id),
    }))
    .sort(
      (a, b) =>
        Number(b.recent) - Number(a.recent) ||
        (recentOrder.get(a.id) ?? 0) - (recentOrder.get(b.id) ?? 0) ||
        Number(b.premium) - Number(a.premium) ||
        a.name.localeCompare(b.name),
    );
}

/** Invite up to three people you follow to a live match; you host it and start it when ready. */
export async function createMatch(hostId: string, inviteIds: string[], game: DuelGame): Promise<string> {
  const ids = [...new Set(inviteIds)].filter((x) => x && x !== hostId).slice(0, MAX_PLAYERS - 1);
  if (!ids.length) throw new Error("Pick at least one person to play.");
  if (!(await isPremium(hostId))) throw new Error("Live challenges are part of Premium.");
  const admin = createAdminClient();
  const { data: follows } = await admin.from("follows").select("followee_id").eq("follower_id", hostId).in("followee_id", ids);
  const followed = new Set((follows ?? []).map((f) => f.followee_id as string));
  for (const g of ids) {
    if (!followed.has(g)) throw new Error("You can only invite people you follow.");
    if (!(await isPremium(g))) throw new Error("Everyone you invite needs Premium.");
  }
  const id = randomUUID();
  const { error } = await raw(admin)
    .from("arcade_matches")
    .insert({ id, game, host_id: hostId, guest_id: ids[0], player_ids: [hostId], invited_ids: ids, declined_ids: [], seed: randomUUID(), state: {} });
  if (error) throw new Error(error.message);
  await inviteAll(id, hostId, ids, game, admin, false);
  return id;
}

async function inviteAll(id: string, hostId: string, ids: string[], game: DuelGame, admin: Admin, rematch: boolean) {
  const ps = await players([hostId], admin);
  const host = ps.get(hostId)?.name ?? "Someone";
  const group = ids.length > 1 ? ` with ${ids.length} others` : "";
  await Promise.all(
    ids.map((uid) =>
      notify(
        {
          userId: uid,
          kind: "duel_invite",
          title: rematch ? `${host} wants a rematch: ${DUEL_GAME_LABEL[game]}` : `${host} invited you to a ${DUEL_GAME_LABEL[game]}${group}`,
          body: "Tap to join. It starts when the host is ready.",
          href: `/arcade/duel/${id}`,
          dedupeKey: `duel:${id}:${uid}`,
        },
        admin,
      ).catch(() => {}),
    ),
  );
}

/** Join (or pass on) a match you were invited to. */
export async function respond(id: string, userId: string, accept: boolean): Promise<void> {
  let host = "";
  let game: DuelGame = "quiz";
  await mutate(id, userId, (row) => {
    if (!row.invited_ids!.includes(userId)) throw new Error(row.player_ids!.includes(userId) ? "You're already in." : "This invite isn't open anymore.");
    if (row.status !== "pending") throw new Error(row.status === "expired" ? "This invite expired." : "This match already started.");
    if (accept && row.player_ids!.length >= MAX_PLAYERS) throw new Error("This match is full.");
    host = row.host_id;
    game = row.game;
    const invited_ids = row.invited_ids!.filter((x) => x !== userId);
    return accept ? { player_ids: [...row.player_ids!, userId], invited_ids } : { invited_ids, declined_ids: [...row.declined_ids!, userId] };
  });
  const admin = createAdminClient();
  const ps = await players([userId], admin);
  const name = ps.get(userId)?.name ?? "Someone";
  await notify(
    accept
      ? { userId: host, kind: "duel_accept", title: `${name} joined your ${DUEL_GAME_LABEL[game]}`, body: "Start whenever everyone's in.", href: `/arcade/duel/${id}`, dedupeKey: `duel-accept:${id}:${userId}` }
      : { userId: host, kind: "duel_decline", title: `${name} passed on your ${DUEL_GAME_LABEL[game]}`, href: `/arcade/duel/${id}`, dedupeKey: `duel-decline:${id}:${userId}` },
    admin,
  );
}

/** The host starts the match with whoever has joined (at least one other player). */
export async function startMatch(id: string, userId: string): Promise<void> {
  await mutate(id, userId, (row, _seat, now) => {
    if (row.host_id !== userId) throw new Error("Only the host can start.");
    if (row.status !== "pending") return null;
    const n = row.player_ids!.length;
    if (n < 2) throw new Error("Wait for at least one person to join.");
    const ready = Array(n).fill(true);
    const state: DuelState =
      row.game === "quiz"
        ? { ...emptyQuizState(n), ready, q: 0, qStart: now + START_DELAY_MS }
        : ({ kind: "goat", ready, ...goatStart(row.seed, now, n) } as GoatDuelState);
    // Anyone who hasn't answered misses this one.
    return { status: "active", state, invited_ids: [] };
  });
}

/** The host calls the match off; anyone else just leaves the lobby before the start. */
export async function cancelMatch(id: string, userId: string): Promise<void> {
  await mutate(id, userId, (row) => {
    if (row.status !== "pending" && row.status !== "active") return null;
    if (row.host_id === userId) return { status: "cancelled" };
    if (row.status === "pending") {
      return { player_ids: row.player_ids!.filter((x) => x !== userId), invited_ids: row.invited_ids!.filter((x) => x !== userId), declined_ids: [...row.declined_ids!, userId] };
    }
    throw new Error("Only the host can call off a match in progress.");
  });
}

function goatStart(seed: string, now: number, n = 2): Partial<GoatDuelState> {
  const layout = randomLayout(seededRandom(`${seed}-layout`));
  const rosters = Array.from({ length: n }, () => emptyRoster(layout));
  const pool = spinPool(seededRandom(`${seed}-p0`), rosters[0], new Set());
  return { started: true, rosters, turn: 0, pool, rerolls: Array(n).fill(1), lastPick: null, usedPools: [pool.label], best: Array.from({ length: n }, () => []), turnAt: now + START_DELAY_MS };
}

/** A player opened the match (older 1v1 matches start once both have; group matches start from the host). */
export async function markReady(id: string, userId: string): Promise<void> {
  await mutate(id, userId, (row, seat, now) => {
    if (row.status !== "active" || seat < 0) return null;
    const s = row.state as QuizDuelState | GoatDuelState;
    if (!s?.ready || s.ready[seat]) return null;
    const ready = s.ready.map((r, i) => r || i === seat);
    const all = ready.every(Boolean);
    if (s.kind === "quiz") return { state: { ...s, ready, ...(all && s.q < 0 ? { q: 0, qStart: now + START_DELAY_MS } : {}) } };
    return { state: { ...s, ready, ...(all && !s.started ? goatStart(row.seed, now, ready.length) : {}) } as GoatDuelState };
  });
}

/** Final scores and the winner (null when the top score is shared). */
function finish(row: Row, scores: number[]): Partial<Row> {
  const w = winnersOf(scores);
  return {
    status: "done",
    scores,
    host_score: scores[0] ?? null,
    guest_score: scores[1] ?? null,
    winner_id: w.length === 1 ? row.player_ids![w[0]] : null,
  };
}

function advanceQuiz(row: Row, s: QuizDuelState, now: number): Partial<Row> {
  const next = { ...s, q: s.q + 1, qStart: now + QUIZ_GAP_MS };
  if (next.q >= QUIZ_LENGTH) return { ...finish(row, next.answers.map(quizTotal)), state: next };
  return { state: next };
}

export async function quizAnswer(id: string, userId: string, q: number, answer: string | null, ok: boolean, ms: number): Promise<void> {
  await mutate(id, userId, (row, seat, now) => {
    const s = row.state as QuizDuelState;
    if (row.status !== "active" || s.kind !== "quiz" || s.q !== q || now < s.qStart - 500 || seat < 0) return null;
    if (s.answers[seat][q]) return null;
    // Server time decides how long it took (the client's number only if it's close).
    const took = Math.min(QUIZ_SECONDS * 1000, Math.max(0, now - s.qStart));
    const used = Math.abs(took - ms) < 1500 ? ms : took;
    const answers = s.answers.map((x) => x.slice());
    answers[seat][q] = { a: answer, ok: !!answer && ok, ms: used };
    const next = { ...s, answers };
    return answers.every((x) => x[q]) ? advanceQuiz(row, next, now) : { state: next };
  });
}

/** Any player can close a question once its clock has run out (a missing answer = a miss). */
export async function quizTimeout(id: string, userId: string, q: number): Promise<void> {
  await mutate(id, userId, (row, _seat, now) => {
    const s = row.state as QuizDuelState;
    if (row.status !== "active" || s.kind !== "quiz" || s.q !== q) return null;
    if (now < s.qStart + QUIZ_SECONDS * 1000 + 400) return null;
    const answers = s.answers.map((x) => x.slice());
    for (const list of answers) list[q] = list[q] ?? { a: null, ok: false, ms: QUIZ_SECONDS * 1000 };
    return advanceQuiz(row, { ...s, answers }, now);
  });
}

/**
 * A GOAT pick or re-spin: the player whose turn it is sends the whole draft after their move
 * (picks and spins happen on their screen). If a player goes quiet past the clock, another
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
    if (seat < 0 || (s.turn !== seat && !overdue)) throw new Error("It's not your pick.");
    // Shape check: same roster spots, nothing removed.
    const keys = Object.keys(s.rosters[0]).sort().join();
    const n = s.rosters.length;
    if (next.rosters?.length !== n || next.rosters.some((r) => Object.keys(r).sort().join() !== keys)) throw new Error("That draft doesn't match.");
    const filled = (rs: GoatDuelState["rosters"]) => rs.flatMap((r) => Object.values(r)).filter(Boolean).length;
    const before = filled(s.rosters);
    const after = filled(next.rosters);
    if (after < before || after > before + 1) throw new Error("That draft doesn't match.");
    const turn = Number.isInteger(next.turn) && next.turn >= 0 && next.turn < n ? next.turn : 0;
    const state: GoatDuelState = { ...s, ...next, turn, turnAt: now };
    if (after === Object.keys(s.rosters[0]).length * n) return { state: { ...state, pool: null }, ...finish(row, next.rosters.map(rosterTotal)) };
    return { state };
  });
  return stale ? { stale } : {};
}

/** A new match with the same players (the person asking hosts; everyone else gets an invite). */
export async function rematch(id: string, userId: string): Promise<string> {
  const admin = createAdminClient();
  const row = await readRow(id, admin);
  if (seatOf(row, userId) < 0) throw new Error("Only players can ask for a rematch.");
  const others = row.player_ids!.filter((x) => x !== userId);
  // A rematch doesn't need a follow: you just played them.
  if (!(await isPremium(userId))) throw new Error("Live challenges are part of Premium.");
  for (const o of others) if (!(await isPremium(o))) throw new Error("Everyone needs Premium for live challenges.");
  const newId = randomUUID();
  const { error } = await raw(admin)
    .from("arcade_matches")
    .insert({ id: newId, game: row.game, host_id: userId, guest_id: others[0] ?? null, player_ids: [userId], invited_ids: others, declined_ids: [], seed: randomUUID(), state: {} });
  if (error) throw new Error(error.message);
  await inviteAll(newId, userId, others, row.game, admin, true);
  return newId;
}

// ── Match chat ──────────────────────────────────────────────────────────────

export interface MatchMessage {
  id: string;
  userId: string;
  body: string;
  at: string;
}

/** Players (and invitees still deciding) can read and write the match's chat. */
async function assertInMatch(id: string, userId: string, admin: Admin) {
  const row = await readRow(id, admin);
  const seat = seatOf(row, userId);
  if (seat < 0 && !row.invited_ids!.includes(userId)) throw new Error("Only players can chat in this match.");
}

export async function getMatchMessages(id: string, userId: string): Promise<MatchMessage[]> {
  const admin = createAdminClient();
  await assertInMatch(id, userId, admin);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (admin as unknown as { from: (t: string) => any })
    .from("match_messages")
    .select("id, user_id, body, created_at")
    .eq("match_id", id)
    .order("created_at", { ascending: false })
    .limit(100);
  return ((data ?? []) as Array<{ id: string; user_id: string; body: string; created_at: string }>)
    .reverse()
    .map((m) => ({ id: m.id, userId: m.user_id, body: m.body, at: m.created_at }));
}

export async function postMatchMessage(id: string, userId: string, body: string): Promise<MatchMessage> {
  const text = body.replace(/\s+/g, " ").trim().slice(0, 200);
  if (!text) throw new Error("Type a message first.");
  const admin = createAdminClient();
  await assertInMatch(id, userId, admin);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = admin as unknown as { from: (t: string) => any };
  // Slow down floods: at most 8 messages in 10 seconds.
  const { count } = await db
    .from("match_messages")
    .select("id", { count: "exact", head: true })
    .eq("match_id", id)
    .eq("user_id", userId)
    .gte("created_at", new Date(Date.now() - 10_000).toISOString());
  if ((count ?? 0) >= 8) throw new Error("Slow down a little.");
  const { data, error } = await db.from("match_messages").insert({ match_id: id, user_id: userId, body: text }).select("id, created_at").single();
  if (error) throw new Error("Couldn't send that.");
  return { id: data.id, userId, body: text, at: data.created_at };
}

// ── Nudges ──────────────────────────────────────────────────────────────────

const nudgeKey = (matchId: string, userId: string) => `duel-nudge:${matchId}:${userId}`;

/** Anyone already in the lobby can nudge someone who hasn't joined yet: once per person, per match. */
export async function nudgeInvitee(id: string, userId: string, targetId: string): Promise<void> {
  const admin = createAdminClient();
  const row = await readRow(id, admin);
  if (seatOf(row, userId) < 0) throw new Error("Join the match first.");
  if (row.status !== "pending") throw new Error("The match has already started.");
  if (!row.invited_ids!.includes(targetId)) throw new Error("They've already answered.");
  const { data: done } = await admin.from("notifications").select("id").eq("user_id", targetId).eq("dedupe_key", nudgeKey(id, targetId)).maybeSingle();
  if (done) throw new Error("They've already been nudged.");
  const name = (await players([userId], admin)).get(userId)?.name ?? "Someone";
  const waiting = row.player_ids!.length;
  await notify(
    {
      userId: targetId,
      kind: "duel_invite",
      title: `${name} is waiting on you: ${DUEL_GAME_LABEL[row.game]}`,
      body: `${waiting} ${waiting === 1 ? "player is" : "players are"} in the lobby. Tap to join.`,
      href: `/arcade/duel/${id}`,
      dedupeKey: nudgeKey(id, targetId),
    },
    admin,
  );
}
