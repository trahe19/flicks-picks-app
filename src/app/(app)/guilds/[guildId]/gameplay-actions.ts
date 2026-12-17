"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { setStarter } from "@/services/lineup.service";
import { addFreeAgent, claimWaiver, cancelClaim, dropMovie } from "@/services/vault.service";
import { proposeTrade, respondToTrade, cancelTrade, vetoTrade } from "@/services/trade.service";

type Result = { error?: string };

async function userId(): Promise<string | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user?.id ?? null;
}

async function run(guildId: string, fn: (uid: string) => Promise<unknown>, paths: string[]): Promise<Result> {
  const uid = await userId();
  if (!uid) return { error: "Please sign in again." };
  try {
    await fn(uid);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Something went wrong." };
  }
  for (const p of paths) revalidatePath(`/guilds/${guildId}${p}`);
  return {};
}

const ROSTER_PATHS = ["/lineup", "/roster", "/vault", "/trades"];

export async function setStarterAction(guildId: string, movieId: string, start: boolean) {
  return run(guildId, (uid) => setStarter(guildId, uid, movieId, start), ["/lineup"]);
}

export async function addFreeAgentAction(guildId: string, addId: string, dropId: string | null) {
  return run(guildId, (uid) => addFreeAgent(guildId, uid, addId, dropId), ROSTER_PATHS);
}

export async function claimWaiverAction(guildId: string, addId: string, dropId: string | null) {
  return run(guildId, (uid) => claimWaiver(guildId, uid, addId, dropId), ["/vault"]);
}

export async function cancelClaimAction(guildId: string, claimId: string) {
  return run(guildId, (uid) => cancelClaim(guildId, uid, claimId), ["/vault"]);
}

export async function dropMovieAction(guildId: string, movieId: string) {
  return run(guildId, (uid) => dropMovie(guildId, uid, movieId), ROSTER_PATHS);
}

export async function proposeTradeAction(guildId: string, recipientId: string, giveIds: string[], getIds: string[], note?: string) {
  return run(guildId, (uid) => proposeTrade(guildId, uid, recipientId, giveIds, getIds, note), ["/trades"]);
}

export async function respondTradeAction(guildId: string, tradeId: string, accept: boolean) {
  return run(guildId, (uid) => respondToTrade(guildId, uid, tradeId, accept), ["/trades"]);
}

export async function cancelTradeAction(guildId: string, tradeId: string) {
  return run(guildId, (uid) => cancelTrade(guildId, uid, tradeId), ["/trades"]);
}

export async function vetoTradeAction(guildId: string, tradeId: string) {
  return run(guildId, (uid) => vetoTrade(guildId, uid, tradeId), ["/trades"]);
}
