import { guildNow, simGuildIds } from "@/services/clock.service";
/**
 * Trades: propose → the other critic accepts → 24-hour review window where the
 * commissioner can veto → the trade goes through.
 *
 *  • Movies, actors and directors, up to 3 of each kind a side. Sides can be uneven
 *    as long as both rosters still fit (movies, actors and directors each have a limit;
 *    finished and Post-Production movies don't take a spot).
 *  • Vault Bucks can sweeten either side when the commissioner allows it (on by default).
 *  • Locked movies (in theaters, month not final) can't be traded.
 *  • Everything is re-checked at execution; if something moved, the trade fails.
 * SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { assertMember, getGuildSettings, loadRoster, activeMovies } from "@/services/lineup.service";
import { bucksLeft } from "@/services/vault.service";
import { notify } from "@/services/notifications.service";
import type { TradeRow } from "@/types/database";
import { isMovieLocked, isReleased } from "@/utils/lineup";
import { parseTalentKey, DEFAULT_TALENT, type TalentRole } from "@/utils/talent";
import { logTrade } from "@/services/activity.service";

type Admin = ReturnType<typeof createAdminClient>;

export const TRADE_REVIEW_HOURS = 24;
export const MAX_TRADE_SIZE = 3;

/** "movie:<id>", "actor:<id>" or "director:<id>". */
export type TradeKey = string;

interface Asset {
  kind: "movie" | TalentRole;
  id: string;
}

function parseKey(key: TradeKey): Asset {
  if (key.startsWith("movie:")) return { kind: "movie", id: key.slice(6) };
  const t = parseTalentKey(key);
  if (t) return { kind: t.role, id: t.personId };
  throw new Error("Something in that trade isn't a movie, actor or director.");
}

export interface TradeItemView {
  key: string;
  kind: "movie" | TalentRole;
  from_critic_id: string;
  title: string;
  image: string | null;
}

export interface TradeView extends TradeRow {
  items: TradeItemView[];
  proposer_name: string;
  recipient_name: string;
  executes_at: string | null;
}

interface Side {
  critic: string;
  assets: Asset[];
  bucks: number;
}

export async function proposeTrade(
  guildId: string,
  proposerId: string,
  recipientId: string,
  giveKeys: TradeKey[],
  getKeys: TradeKey[],
  bucks: { give: number; get: number } = { give: 0, get: 0 },
  note?: string
): Promise<string> {
  const admin = createAdminClient();
  if (proposerId === recipientId) throw new Error("Pick another critic to trade with.");
  const give = [...new Set(giveKeys)].map(parseKey);
  const get = [...new Set(getKeys)].map(parseKey);
  const giveBucks = Math.max(0, Math.round(bucks.give || 0));
  const getBucks = Math.max(0, Math.round(bucks.get || 0));
  await assertMember(admin, guildId, proposerId);
  await assertMember(admin, guildId, recipientId);
  const guild = await getGuildSettings(admin, guildId);
  const a: Side = { critic: proposerId, assets: give, bucks: giveBucks };
  const b: Side = { critic: recipientId, assets: get, bucks: getBucks };
  await validateTrade(admin, guildId, guild.season_year, a, b, await guildNow(guildId, admin));

  const { data: trade, error } = await admin
    .from("trades")
    .insert({
      guild_id: guildId,
      season_year: guild.season_year,
      proposer_id: proposerId,
      recipient_id: recipientId,
      note: note?.slice(0, 280) || null,
      bucks_from_proposer: giveBucks,
      bucks_from_recipient: getBucks,
    })
    .select("id")
    .single();
  if (error || !trade) throw new Error(error?.message ?? "Couldn't create the trade.");
  const row = (x: Asset, from: string) =>
    x.kind === "movie"
      ? { trade_id: trade.id, movie_id: x.id, person_id: null, talent_role: null, from_critic_id: from }
      : { trade_id: trade.id, movie_id: null, person_id: x.id, talent_role: x.kind, from_critic_id: from };
  const items = [...give.map((x) => row(x, proposerId)), ...get.map((x) => row(x, recipientId))];
  if (items.length) {
    const { error: itemErr } = await admin.from("trade_items").insert(items);
    if (itemErr) {
      await admin.from("trades").delete().eq("id", trade.id);
      throw new Error(itemErr.message);
    }
  }
  // Practice bots answer right away, so trading can be tried against them.
  const { data: bot } = await admin.from("profiles").select("is_bot").eq("id", recipientId).maybeSingle();
  if (bot?.is_bot) await botAnswer(admin, guildId, trade.id, recipientId, a, b);
  else {
    const { data: me } = await admin.from("profiles").select("display_name").eq("id", proposerId).maybeSingle();
    await notify({ userId: recipientId, kind: "trade", title: `${me?.display_name ?? "A critic"} sent you a trade offer`, href: `/guilds/${guildId}/trades`, dedupeKey: `trade:${trade.id}` }, admin);
  }
  return trade.id;
}

/**
 * A bot takes a trade when what it gets is worth about as much as what it gives
 * (by buzz: TMDB popularity; a Vault Buck counts as one point of buzz).
 */
async function botAnswer(admin: Admin, guildId: string, tradeId: string, botId: string, human: Side, bot: Side): Promise<void> {
  const movieIds = [...human.assets, ...bot.assets].filter((x) => x.kind === "movie").map((x) => x.id);
  const personIds = [...human.assets, ...bot.assets].filter((x) => x.kind !== "movie").map((x) => x.id);
  const [{ data: movies }, { data: people }] = await Promise.all([
    movieIds.length ? admin.from("movies").select("id, popularity").in("id", movieIds) : Promise.resolve({ data: [] as Array<{ id: string; popularity: number | null }> }),
    personIds.length ? admin.from("people").select("id, popularity").in("id", personIds) : Promise.resolve({ data: [] as Array<{ id: string; popularity: number | null }> }),
  ]);
  const pop = (x: Asset) => Number((x.kind === "movie" ? movies : people)?.find((m) => m.id === x.id)?.popularity ?? 0);
  const value = (s: Side) => s.assets.reduce((n, x) => n + pop(x), 0) + s.bucks;
  const accept = value(bot) === 0 || value(human) >= value(bot) * 0.9;
  try {
    await respondToTrade(guildId, botId, tradeId, accept);
  } catch {
    // Leave it open; the person can cancel.
  }
}

async function loadTalent(admin: Admin, rosterId: string) {
  const { data } = await admin.from("roster_people").select("person_id, role, banked_at").eq("roster_id", rosterId);
  return (data ?? []) as Array<{ person_id: string; role: TalentRole; banked_at: string | null }>;
}

async function validateTrade(
  admin: Admin,
  guildId: string,
  season: number,
  a: Side,
  b: Side,
  now: Date = new Date()
): Promise<{ aRoster: string; bRoster: string }> {
  if (!a.assets.length && !b.assets.length) throw new Error("Add at least one movie, actor or director.");
  if ((!a.assets.length && !a.bucks) || (!b.assets.length && !b.bucks)) throw new Error("Each side needs to give something.");
  for (const s of [a, b]) {
    for (const kind of ["movie", "actor", "director"] as const) {
      if (s.assets.filter((x) => x.kind === kind).length > MAX_TRADE_SIZE) throw new Error(`Up to ${MAX_TRADE_SIZE} ${kind}s a side.`);
    }
  }
  const [guild, { data: g }] = await Promise.all([
    getGuildSettings(admin, guildId),
    admin.from("guilds").select("trade_bucks, actor_picks, director_picks").eq("id", guildId).single(),
  ]);
  if ((a.bucks || b.bucks) && g?.trade_bucks === false) throw new Error("Vault Bucks can't be traded in this league.");

  const [ra, rb] = await Promise.all([loadRoster(admin, guildId, a.critic, season), loadRoster(admin, guildId, b.critic, season)]);
  if (!ra.rosterId || !rb.rosterId) throw new Error("Both critics need a roster.");
  const [ta, tb] = await Promise.all([loadTalent(admin, ra.rosterId), loadTalent(admin, rb.rosterId)]);

  const check = (side: Side, roster: typeof ra, talent: typeof ta, who: string) => {
    for (const x of side.assets) {
      if (x.kind === "movie") {
        const rm = roster.movies.find((m) => m.movie_id === x.id);
        if (!rm) throw new Error(`${who} no longer has one of those movies.`);
        if (isMovieLocked(rm.movies!.release_date, now)) throw new Error(`"${rm.movies!.title}" is in theaters and locked until its month is final.`);
      } else if (!talent.some((t) => t.person_id === x.id && t.role === x.kind)) {
        throw new Error(`${who} no longer has one of those ${x.kind}s.`);
      }
    }
  };
  check(a, ra, ta, "The proposer");
  check(b, rb, tb, "The other critic");

  // Both rosters must still fit after the swap (finished movies don't take a spot).
  const fits = (roster: typeof ra, talent: typeof ta, out: Side, inn: Side, who: string) => {
    const activeIds = new Set(activeMovies(roster.movies).map((m) => m.movie_id));
    const outActive = out.assets.filter((x) => x.kind === "movie" && activeIds.has(x.id)).length;
    const otherRoster = roster === ra ? rb : ra;
    const otherActive = new Set(activeMovies(otherRoster.movies).map((m) => m.movie_id));
    const inActive = inn.assets.filter((x) => x.kind === "movie" && otherActive.has(x.id)).length;
    if (activeIds.size - outActive + inActive > guild.max_roster_size) throw new Error(`${who} would have too many movies. Drop one first.`);
    for (const role of ["actor", "director"] as const) {
      const limit = role === "actor" ? g?.actor_picks ?? DEFAULT_TALENT.actorPicks : g?.director_picks ?? DEFAULT_TALENT.directorPicks;
      const have = talent.filter((t) => t.role === role && !t.banked_at).length;
      const net = have - out.assets.filter((x) => x.kind === role).length + inn.assets.filter((x) => x.kind === role).length;
      if (net > limit && net > have) throw new Error(`${who} would have too many ${role}s.`);
    }
  };
  fits(ra, ta, a, b, "You");
  fits(rb, tb, b, a, "They");

  for (const s of [a, b]) {
    if (s.bucks > 0 && s.bucks > (await bucksLeft(admin, guildId, season, s.critic, guild.vault_budget))) {
      throw new Error(`${s === a ? "You don't" : "They don't"} have that many Vault Bucks left.`);
    }
  }
  return { aRoster: ra.rosterId, bRoster: rb.rosterId };
}

type ItemRow = { movie_id: string | null; person_id: string | null; talent_role: TalentRole | null; from_critic_id: string };
type TradeWithItems = TradeRow & { trade_items: ItemRow[] };

function sidesOf(trade: TradeWithItems): [Side, Side] {
  const assets = (from: string): Asset[] =>
    trade.trade_items
      .filter((i) => i.from_critic_id === from)
      .map((i) => (i.movie_id ? { kind: "movie" as const, id: i.movie_id } : { kind: i.talent_role!, id: i.person_id! }));
  return [
    { critic: trade.proposer_id, assets: assets(trade.proposer_id), bucks: trade.bucks_from_proposer ?? 0 },
    { critic: trade.recipient_id, assets: assets(trade.recipient_id), bucks: trade.bucks_from_recipient ?? 0 },
  ];
}

const movieIdsOf = (s: Side) => s.assets.filter((x) => x.kind === "movie").map((x) => x.id);

async function loadTrade(admin: Admin, tradeId: string, guildId: string) {
  const { data } = await admin.from("trades").select("*, trade_items(*)").eq("id", tradeId).eq("guild_id", guildId).single();
  if (!data) throw new Error("Trade not found.");
  return data as unknown as TradeWithItems;
}

export async function respondToTrade(guildId: string, userId: string, tradeId: string, accept: boolean): Promise<void> {
  const admin = createAdminClient();
  const trade = await loadTrade(admin, tradeId, guildId);
  if (trade.recipient_id !== userId) throw new Error("Only the critic receiving the offer can answer it.");
  if (trade.status !== "proposed") throw new Error("This trade is no longer open.");
  const [a, b] = sidesOf(trade);
  if (accept) await validateTrade(admin, guildId, trade.season_year, a, b, await guildNow(guildId, admin));
  const now = new Date().toISOString();
  await admin
    .from("trades")
    .update(accept ? { status: "accepted", accepted_at: now } : { status: "declined", resolved_at: now })
    .eq("id", tradeId)
    .eq("status", "proposed");
  if (accept) await logTrade(guildId, "trade_accepted", trade.proposer_id, trade.recipient_id, movieIdsOf(a), movieIdsOf(b));
  await notify(
    {
      userId: trade.proposer_id,
      kind: "trade",
      title: accept ? "Your trade offer was accepted" : "Your trade offer was declined",
      body: accept ? `It goes through in ${TRADE_REVIEW_HOURS} hours unless the commissioner vetoes it.` : null,
      href: `/guilds/${guildId}/trades`,
      dedupeKey: `trade-answer:${tradeId}`,
    },
    admin
  );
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
export async function processDueTrades(guildId?: string, now: Date = new Date(), opts: { skipReview?: boolean } = {}): Promise<number> {
  const admin = createAdminClient();
  const cutoff = new Date(now.getTime() - TRADE_REVIEW_HOURS * 3_600_000).toISOString();
  let q = admin.from("trades").select("*, trade_items(*)").eq("status", "accepted");
  // The simulator runs on its own calendar, so accepted trades there go through on the next advance.
  if (!opts.skipReview) q = q.lte("accepted_at", cutoff);
  if (guildId) q = q.eq("guild_id", guildId);
  const { data: fetched } = await q;
  const sims = guildId ? new Set<string>() : await simGuildIds(admin);
  const data = (fetched ?? []).filter((t) => !sims.has(t.guild_id)) as unknown as TradeWithItems[];
  let done = 0;
  for (const trade of data) {
    const stamp = new Date().toISOString();
    try {
      const [a, b] = sidesOf(trade);
      const { aRoster, bRoster } = await validateTrade(admin, trade.guild_id, trade.season_year, a, b, now);
      // Claim the trade first so two runs can't both execute it.
      const { data: claimed } = await admin
        .from("trades")
        .update({ status: "completed", resolved_at: stamp })
        .eq("id", trade.id)
        .eq("status", "accepted")
        .select("id");
      if (!claimed?.length) continue;
      await moveAssets(admin, aRoster, bRoster, a, now);
      await moveAssets(admin, bRoster, aRoster, b, now);
      // Vault Bucks move by ledger: completed trades count in each critic's balance.
      await logTrade(trade.guild_id, "trade_completed", trade.proposer_id, trade.recipient_id, movieIdsOf(a), movieIdsOf(b));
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

/** Moves one side's movies and talent from one roster to the other. */
async function moveAssets(admin: Admin, fromRoster: string, toRoster: string, side: Side, now: Date) {
  const movies = movieIdsOf(side);
  if (movies.length) {
    const { data: rows } = await admin.from("roster_movies").select("movie_id, banked_at, post_production, movies(release_date)").eq("roster_id", fromRoster).in("movie_id", movies);
    type R = { movie_id: string; banked_at: string | null; post_production: boolean; movies: { release_date: string | null } | null };
    const list = (rows ?? []) as unknown as R[];
    // Delete then re-insert so the one-roster-per-movie trigger never sees a duplicate.
    await admin.from("roster_movies").delete().eq("roster_id", fromRoster).in("movie_id", movies);
    const { error } = await admin.from("roster_movies").insert(
      list.map((r) => ({
        roster_id: toRoster,
        movie_id: r.movie_id,
        acquired_via: "trade" as const,
        is_starter: isReleased(r.movies?.release_date ?? null, now) ? false : null,
        banked_at: r.banked_at,
        post_production: r.post_production,
      }))
    );
    if (error) throw new Error(error.message);
  }
  for (const x of side.assets.filter((x) => x.kind !== "movie")) {
    await admin.from("roster_people").delete().eq("roster_id", fromRoster).eq("person_id", x.id).eq("role", x.kind as TalentRole);
    await admin.from("talent_starts").delete().eq("roster_id", fromRoster).eq("person_id", x.id).eq("role", x.kind as TalentRole);
    const { error } = await admin.from("roster_people").insert({ roster_id: toRoster, person_id: x.id, role: x.kind as TalentRole, acquired_via: "trade" });
    if (error) throw new Error(error.message);
  }
}

export async function getTrades(guildId: string): Promise<TradeView[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("trades")
    .select("*, trade_items(movie_id, person_id, talent_role, from_critic_id, movies(title, poster_url), people(name, profile_url))")
    .eq("guild_id", guildId)
    .order("created_at", { ascending: false })
    .limit(50);
  type Raw = TradeRow & {
    trade_items: Array<
      ItemRow & { movies: { title: string; poster_url: string | null } | null; people: { name: string; profile_url: string | null } | null }
    >;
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
      key: i.movie_id ? `movie:${i.movie_id}` : `${i.talent_role}:${i.person_id}`,
      kind: i.movie_id ? ("movie" as const) : i.talent_role!,
      from_critic_id: i.from_critic_id,
      title: i.movie_id ? i.movies?.title ?? "Movie" : i.people?.name ?? "Talent",
      image: i.movie_id ? i.movies?.poster_url ?? null : i.people?.profile_url ?? null,
    })),
    proposer_name: name(t.proposer_id),
    recipient_name: name(t.recipient_id),
    executes_at: t.accepted_at ? new Date(new Date(t.accepted_at).getTime() + TRADE_REVIEW_HOURS * 3_600_000).toISOString() : null,
  }));
}
