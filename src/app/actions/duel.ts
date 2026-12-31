"use server";

import { createClient } from "@/lib/supabase/server";
import { isPremium } from "@/services/premium.service";
import {
  cancelMatch,
  challengeable,
  createMatch,
  getMatch,
  goatMove,
  markReady,
  quizAnswer,
  quizTimeout,
  rematch,
  respond,
  startMatch,
  getMatchMessages,
  nudgeInvitee,
  postMatchMessage,
  type MatchMessage,
  framesGuess,
  framesTimeout,
  gridGuess,
  hiloAnswer,
  raceTimeout,
} from "@/services/duel.service";
import type { ChallengePerson, DuelGame, DuelMatch, GoatDuelState } from "@/utils/duel";

async function me(): Promise<string> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in first.");
  return user.id;
}
const fail = (e: unknown, fallback: string) => ({ error: e instanceof Error ? e.message : fallback });

/** Who you can challenge (Premium players you follow), and whether you have Premium yourself. */
export async function challengeListAction(): Promise<{ signedIn: boolean; premium: boolean; friends: ChallengePerson[] }> {
  try {
    const userId = await me();
    // Both lookups at once: the list is only shown if you have Premium, but fetching it in parallel
    // saves a full round trip on every open.
    const [premium, friends] = await Promise.all([isPremium(userId), challengeable(userId)]);
    return { signedIn: true, premium, friends: premium ? friends : [] };
  } catch {
    return { signedIn: false, premium: false, friends: [] };
  }
}

export async function challengeAction(inviteIds: string[], game: DuelGame): Promise<{ id?: string; error?: string }> {
  try {
    return { id: await createMatch(await me(), inviteIds, game) };
  } catch (e) {
    return fail(e, "Couldn't send the challenge.");
  }
}

export async function matchAction(id: string): Promise<{ match?: DuelMatch; error?: string }> {
  try {
    return { match: await getMatch(id, await me()) };
  } catch (e) {
    return fail(e, "Couldn't load the match.");
  }
}

export async function respondAction(id: string, accept: boolean): Promise<{ error?: string }> {
  try {
    await respond(id, await me(), accept);
    return {};
  } catch (e) {
    return fail(e, "Couldn't answer the challenge.");
  }
}

export async function startMatchAction(id: string): Promise<{ error?: string }> {
  try {
    await startMatch(id, await me());
    return {};
  } catch (e) {
    return fail(e, "Couldn't start.");
  }
}

export async function cancelMatchAction(id: string): Promise<{ error?: string }> {
  try {
    await cancelMatch(id, await me());
    return {};
  } catch (e) {
    return fail(e, "Couldn't cancel.");
  }
}

export async function readyAction(id: string): Promise<{ error?: string }> {
  try {
    await markReady(id, await me());
    return {};
  } catch (e) {
    return fail(e, "Couldn't join the match.");
  }
}

export async function quizAnswerAction(id: string, q: number, answer: string | null, ok: boolean, ms: number): Promise<{ error?: string }> {
  try {
    await quizAnswer(id, await me(), q, answer, ok, ms);
    return {};
  } catch (e) {
    return fail(e, "Couldn't send your answer.");
  }
}

export async function quizTimeoutAction(id: string, q: number): Promise<void> {
  try {
    await quizTimeout(id, await me(), q);
  } catch {
    /* the other screen got there first */
  }
}

export async function goatMoveAction(
  id: string,
  version: number,
  next: Pick<GoatDuelState, "rosters" | "turn" | "pool" | "rerolls" | "lastPick" | "usedPools" | "best">,
): Promise<{ error?: string; stale?: boolean }> {
  try {
    return await goatMove(id, await me(), version, next);
  } catch (e) {
    return fail(e, "Couldn't send your pick.");
  }
}

export async function rematchAction(id: string): Promise<{ id?: string; error?: string }> {
  try {
    return { id: await rematch(id, await me()) };
  } catch (e) {
    return fail(e, "Couldn't start a rematch.");
  }
}

export async function matchMessagesAction(id: string): Promise<{ messages?: MatchMessage[]; error?: string }> {
  try {
    return { messages: await getMatchMessages(id, await me()) };
  } catch (e) {
    return fail(e, "Couldn't load the chat.");
  }
}

export async function sendMatchMessageAction(id: string, body: string): Promise<{ message?: MatchMessage; error?: string }> {
  try {
    return { message: await postMatchMessage(id, await me(), body) };
  } catch (e) {
    return fail(e, "Couldn't send that.");
  }
}

export async function nudgeAction(id: string, targetId: string): Promise<{ error?: string }> {
  try {
    await nudgeInvitee(id, await me(), targetId);
    return {};
  } catch (e) {
    return fail(e, "Couldn't nudge them.");
  }
}

export async function framesDuelGuessAction(id: string, round: number, guessId: string | null): Promise<{ correct?: boolean; error?: string }> {
  try {
    return await framesGuess(id, await me(), round, guessId);
  } catch (e) {
    return fail(e, "Couldn't send your guess.");
  }
}

export async function framesDuelTimeoutAction(id: string, round: number): Promise<void> {
  try {
    await framesTimeout(id, await me(), round);
  } catch {
    /* another screen got there first */
  }
}

export async function hiloDuelAction(id: string, step: number, higher: boolean): Promise<{ right?: boolean; error?: string }> {
  try {
    return await hiloAnswer(id, await me(), step, higher);
  } catch (e) {
    return fail(e, "Couldn't send your answer.");
  }
}

export async function gridDuelGuessAction(id: string, cell: string, movieId: string): Promise<{ correct?: boolean; title?: string; error?: string }> {
  try {
    return await gridGuess(id, await me(), cell, movieId);
  } catch (e) {
    return fail(e, "Couldn't send your guess.");
  }
}

export async function raceTimeoutAction(id: string): Promise<void> {
  try {
    await raceTimeout(id, await me());
  } catch {
    /* another screen got there first */
  }
}
