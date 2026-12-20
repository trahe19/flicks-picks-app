import { guildNow, simGuildIds } from "@/services/clock.service";
/**
 * Trades: propose a swap → the other critic accepts → 24-hour review window
 * where the guild owner can veto → the trade goes through.
 *
 *  • Equal numbers of movies on each side (1–3), so roster sizes never change.
 *  • Locked movies (in theaters, month not final) can't be traded.
 *  • Everything is re-checked at execution; if a movie moved, the trade fails.
 * SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { assertMember, getGuildSettings, loadRoster } from "@/services/lineup.service";
import type { TradeRow } from "@/types/database";
import { isMovieLocked, isReleased } from "@/utils/lineup";
import { logTrade } from "@/services/activity.service";

type Admin = ReturnType<typeof createAdminClient>;

export const TRADE_REVIEW_HOURS = 24;
export const MAX_TRADE_SIZE = 3;

export interface TradeView extends TradeRow {
  items: Array<{ movie_id: string; from_critic_id: string; title: string; poster_url: string | null; release_date: string | null }>;
  proposer_name: string;
  recipient_name: string;
  executes_at: string | null;
}

export async function proposeTrade(
  guildId: string,
  proposerId: string,
  recipientId: string,
  giveIds: string[],
  getIds: string[],
  note?: string
): Promise<string> {
  const admin = createAdminClient();
  if (proposerId === recipientId) throw new Error("Pick another critic to trade with.");
  const give = [...new Set(giveIds)];
  const get = [...new Set(getIds)];
  if (!give.length || give.length !== get.length) throw new Error("Trade the same number of movies on each side.");
  if (give.length > MAX_TRADE_SIZE) throw new Error(`Trades are limited to ${MAX_TRADE_SIZE} movies a side.`);
  await assertMember(admin, guildId, proposerId);
  await assertMember(admin, guildId, recipientId);
  const guild = await getGuildSettings(admin, guildId);
  await validateSides(admin, guildId, guild.season_year, proposerId, give, recipientId, get, await guildNow(guildId, admin));

  const { data: trade, error } = await admin
    .from("trades")
    .insert({ guild_id: guildId, season_year: guild.season_year, proposer_id: proposerId, recipient_id: recipientId, note: note?.slice(0, 280) || null })
    .select("id")
    .single();
  if (error || !trade) throw new Error(error?.message ?? "Couldn't create the trade.");
  const items = [
    ...give.map((movie_id) => ({ trade_id: trade.id, movie_id, from_critic_id: proposerId })),
    ...get.map((movie_id) => ({ trade_id: trade.id, movie_id, from_critic_id: recipientId })),
  ];
  const { error: itemErr } = await admin.from("trade_items").insert(items);
  if (itemErr) {
    await admin.from("trades").delete().eq("id", trade.id);
    throw new Error(itemErr.message);
  }
  // Practice bots answer right away, so trading can be tried against them.
  const { data: bot } = await admin.from("profiles").select("is_bot").eq("id", recipientId).maybeSingle();
  if (bot?.is_bot) await botAnswer(admin, guildId, trade.id, recipientId, give, get);
  return trade.id;
}

/**
 * A bot takes a trade when what it gets is worth about as much as what it gives
 * (by buzz: TMDB popularity, the same signal bots draft by).
 */
async function botAnswer(admin: Admin, guildId: string, tradeId: string, botId: string, theyGet: string[], theyGive: string[]): Promise<void> {
  const { data: movies } = await admin.from("movies").select("id, popularity").in("id", [...theyGet, ...theyGive]);
  const value = (ids: string[]) => ids.reduce((n, id) => n + Number(movies?.find((m) => m.id === id)?.popularity ?? 0), 0);
  const accept = value(theyGive) === 0 || value(theyGet) >= value(theyGive) * 0.9;
  try {
    await respondToTrade(guildId, botId, tradeId, accept);
  } catch {
    // Leave it open; the person can cancel.
  }
}

async function validateSides(
  admin: Admin,
  guildId: string,
  season: number,
  aId: string,
  aMovies: string[],
  bId: string,
  bMovies: string[],
  now: Date = new Date()
): Promise<{ aRoster: string; bRoster: string }> {
  const [a, b] = await Promise.all([loadRoster(admin, guildId, aId, season), loadRoster(admin, guildId, bId, season)]);
  const check = (roster: typeof a, ids: string[], who: string) => {
    for (const id of ids) {
      const rm = roster.movies.find((m) => m.movie_id === id);
      if (!rm) throw new Error(`${who} no longer has one of those movies.`);
      if (isMovieLocked(rm.movies!.release_date, now)) throw new Error(`"${rm.movies!.title}" is in theaters and locked until its month is final.`);
    }
  };
  check(a, aMovies, "The proposer");
  check(b, bMovies, "The other critic");
  if (!a.rosterId || !b.rosterId) throw new Error("Both critics need a roster.");
  return { aRoster: a.rosterId, bRoster: b.rosterId };
}

async function loadTrade(admin: Admin, tradeId: string, guildId: string) {
  const { data } = await admin.from("trades").select("*, trade_items(*)").eq("id", tradeId).eq("guild_id", guildId).single();
  if (!data) throw new Error("Trade not found.");
  return data as unknown as TradeRow & { trade_items: Array<{ movie_id: string; from_critic_id: string }> };
}

export async function respondToTrade(guildId: string, userId: string, tradeId: string, accept: boolean): Promise<void> {
  const admin = createAdminClient();
  const trade = await loadTrade(admin, tradeId, guildId);
  if (trade.recipient_id !== userId) throw new Error("Only the critic receiving the offer can answer it.");
  if (trade.status !== "proposed") throw new Error("This trade is no longer open.");
  if (accept) {
    const give = trade.trade_items.filter((i) => i.from_critic_id === trade.proposer_id).map((i) => i.movie_id);
    const get = trade.trade_items.filter((i) => i.from_critic_id === trade.recipient_id).map((i) => i.movie_id);
    await validateSides(admin, guildId, trade.season_year, trade.proposer_id, give, trade.recipient_id, get, await guildNow(guildId, admin));
  }
  const now = new Date().toISOString();
  await admin
    .from("trades")
    .update(accept ? { status: "accepted", accepted_at: now } : { status: "declined", resolved_at: now })
    .eq("id", tradeId)
    .eq("status", "proposed");
  if (accept) {
    const give = trade.trade_items.filter((i) => i.from_critic_id === trade.proposer_id).map((i) => i.movie_id);
    const get = trade.trade_items.filter((i) => i.from_critic_id === trade.recipient_id).map((i) => i.movie_id);
    await logTrade(guildId, "trade_accepted", trade.proposer_id, trade.recipient_id, give, get);
  }
}

export async function cancelTrade(guildId: string, userId: string, tradeId: string): Promise<void> {
  const admin = createAdminClient();
  const trade = await loadTrade(admin, tradeId, guildId);
  if (trade.proposer_id !== userId) throw new Error("Only the critic who proposed it can cancel.");
  if (trade.status !== "proposed") throw new Error("This trade can't be cancelled now.");
  await admin.from("trades").update({ status: "cancelled", resolved_at: new Date().toISOString() }).eq("id", tradeId);
}

export async function vetoTrade(guildId: string, userId: string, tradeId: string): Promise<void> {
  const admin = createAdminClient();
  const guild = await getGuildSettings(admin, guildId);
  if (guild.owner_id !== userId) throw new Error("Only the guild owner can veto trades.");
  const trade = await loadTrade(admin, tradeId, guildId);
  if (trade.status !== "accepted") throw new Error("Only accepted trades waiting on review can be vetoed.");
  await admin.from("trades").update({ status: "vetoed", resolved_at: new Date().toISOString() }).eq("id", tradeId);
  await logTrade(guildId, "trade_vetoed", trade.proposer_id, trade.recipient_id, [], []);
}

/** Executes accepted trades whose review window has passed. Pass a guildId to limit to one guild. */
export async function processDueTrades(
  guildId?: string,
  now: Date = new Date(),
  opts: { skipReview?: boolean } = {}
): Promise<number> {
  const admin = createAdminClient();
  const cutoff = new Date(now.getTime() - TRADE_REVIEW_HOURS * 3_600_000).toISOString();
  let q = admin.from("trades").select("*, trade_items(*)").eq("status", "accepted");
  // The simulator runs on its own calendar, so accepted trades there go through on the next advance.
  if (!opts.skipReview) q = q.lte("accepted_at", cutoff);
  if (guildId) q = q.eq("guild_id", guildId);
  const { data: fetched } = await q;
  const sims = guildId ? new Set<string>() : await simGuildIds(admin);
  const data = (fetched ?? []).filter((t) => !sims.has(t.guild_id));
  let done = 0;
  for (const trade of (data ?? []) as unknown as Array<TradeRow & { trade_items: Array<{ movie_id: string; from_critic_id: string }> }>) {
    const stamp = new Date().toISOString();
    try {
      const give = trade.trade_items.filter((i) => i.from_critic_id === trade.proposer_id).map((i) => i.movie_id);
      const get = trade.trade_items.filter((i) => i.from_critic_id === trade.recipient_id).map((i) => i.movie_id);
      const { aRoster, bRoster } = await validateSides(admin, trade.guild_id, trade.season_year, trade.proposer_id, give, trade.recipient_id, get, now);
      // Claim the trade first so two runs can't both execute it.
      const { data: claimed } = await admin
        .from("trades").update({ status: "completed", resolved_at: stamp })
        .eq("id", trade.id).eq("status", "accepted").select("id");
      if (!claimed?.length) continue;
      // Delete then re-insert so the one-roster-per-movie trigger never sees a duplicate.
      const { data: rel } = await admin.from("movies").select("id, release_date").in("id", [...give, ...get]);
      const startFlag = (id: string) => (isReleased(rel?.find((m) => m.id === id)?.release_date ?? null, now) ? false : null);
      await admin.from("roster_movies").delete().eq("roster_id", aRoster).in("movie_id", give);
      await admin.from("roster_movies").delete().eq("roster_id", bRoster).in("movie_id", get);
      const { error } = await admin.from("roster_movies").insert([
        ...give.map((movie_id) => ({ roster_id: bRoster, movie_id, acquired_via: "trade" as const, is_starter: startFlag(movie_id) })),
        ...get.map((movie_id) => ({ roster_id: aRoster, movie_id, acquired_via: "trade" as const, is_starter: startFlag(movie_id) })),
      ]);
      if (error) throw new Error(error.message);
      await logTrade(trade.guild_id, "trade_completed", trade.proposer_id, trade.recipient_id, give, get);
      done++;
    } catch (e) {
      await admin
        .from("trades")
        .update({ status: "failed", resolved_at: stamp, fail_reason: e instanceof Error ? e.message : String(e) })
        .eq("id", trade.id)
        .in("status", ["accepted", "completed"]);
    }
  }
  return done;
}

export async function getTrades(guildId: string): Promise<TradeView[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("trades")
    .select("*, trade_items(movie_id, from_critic_id, movies(title, poster_url, release_date))")
    .eq("guild_id", guildId)
    .order("created_at", { ascending: false })
    .limit(50);
  type Raw = TradeRow & {
    trade_items: Array<{ movie_id: string; from_critic_id: string; movies: { title: string; poster_url: string | null; release_date: string | null } | null }>;
  };
  const rows = (data ?? []) as unknown as Raw[];
  const ids = [...new Set(rows.flatMap((t) => [t.proposer_id, t.recipient_id]))];
  const { data: profiles } = ids.length
    ? await admin.from("profiles").select("id, display_name").in("id", ids)
    : { data: [] as Array<{ id: string; display_name: string }> };
  const name = (id: string) => profiles?.find((p) => p.id === id)?.display_name ?? "Critic";
  return rows.map(({ trade_items, ...t }) => ({
    ...t,
    items: trade_items.map((i) => ({
      movie_id: i.movie_id,
      from_critic_id: i.from_critic_id,
      title: i.movies?.title ?? "Movie",
      poster_url: i.movies?.poster_url ?? null,
      release_date: i.movies?.release_date ?? null,
    })),
    proposer_name: name(t.proposer_id),
    recipient_name: name(t.recipient_id),
    executes_at: t.accepted_at ? new Date(new Date(t.accepted_at).getTime() + TRADE_REVIEW_HOURS * 3_600_000).toISOString() : null,
  }));
}
