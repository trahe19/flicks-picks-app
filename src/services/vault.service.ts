import { guildNow, simGuildIds } from "@/services/clock.service";
/**
 * The Vault: every season movie nobody owns.
 *
 *  • Every add is a BLIND BID in Vault Bucks ($0 is fine). Each critic gets
 *    guilds.vault_budget (100) per season.
 *  • Bids settle once a week (Wednesday, in the daily job): highest bid wins;
 *    ties go to the critic lower in the standings, then the earlier bid.
 *    Losing bids cost nothing.
 *  • Dropping a movie is instant; it goes back into the Vault.
 *  • Only movies that haven't opened yet are listed: a movie picked up after
 *    release joins the bench (lineups lock at release), so it could never score.
 *  • Movies in theaters whose month isn't final can't be dropped.
 * SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { withStats, POOL_LANGUAGE_FILTER, POOL_MIN_POPULARITY } from "@/services/movie.service";
import { activeMovies, assertMember, getGuildSettings, loadRoster } from "@/services/lineup.service";
import { logDrop, logVaultWin } from "@/services/activity.service";
import { processTalentBids } from "@/services/talent-vault.service";
import type { Movie, MovieStats, MovieWithStats } from "@/types";
import { isMovieLocked, isReleased, releaseMonth } from "@/utils/lineup";
import { seasonWindow, seasonMonths } from "@/utils/season";

type Admin = ReturnType<typeof createAdminClient>;
type MovieJoin = Movie & { movie_stats?: MovieStats | MovieStats[] | null };

export const BID_DAY_UTC = 3; // Wednesday
export const DEFAULT_VAULT_BUDGET = 100;

export interface VaultMovie {
  movie: MovieWithStats;
  month: number;
  fillsEmptyMonth: boolean;
  myBid: number | null;
}

export interface VaultView {
  movies: VaultMovie[];
  myBids: Array<{ id: string; amount: number; add: MovieWithStats | null; drop: MovieWithStats | null }>;
  recent: Array<{ critic: string; title: string; amount: number; at: string }>;
  budget: number;
  spent: number;
  pendingTotal: number;
  rosterCount: number;
  rosterLimit: number;
  nextBidRun: string;
  emptyMonths: number[]; // months still to play where you have no movie
  /** Dynasty: next season's movies you can bid on for your one future spot (empty otherwise). */
  futures: VaultMovie[];
  /** Dynasty: you already hold a future movie. */
  hasFuture: boolean;
}

async function rosteredInGuild(admin: Admin, guildId: string, seasonYear: number): Promise<Set<string>> {
  const { data } = await admin
    .from("rosters")
    .select("roster_movies(movie_id)")
    .eq("guild_id", guildId)
    .eq("season_year", seasonYear);
  return new Set(
    ((data ?? []) as unknown as Array<{ roster_movies: Array<{ movie_id: string }> }>).flatMap((r) =>
      r.roster_movies.map((rm) => rm.movie_id)
    )
  );
}

/** Bids settle in the daily job (10:00 UTC ≈ 5–6 AM Eastern) on Wednesdays. */
export const BID_RUN_HOUR_UTC = 10;

/** "YYYY-MM-DD" of the next bid settlement (today, if it's Wednesday before the run). */
export function nextBidRun(now: Date = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  let add = (BID_DAY_UTC - d.getUTCDay() + 7) % 7;
  if (add === 0 && now.getUTCHours() >= BID_RUN_HOUR_UTC) add = 7;
  d.setUTCDate(d.getUTCDate() + add);
  return d.toISOString().slice(0, 10);
}

/** First release date you can still win: anything opening on or before settlement day can't score for you. */
export function firstWinnableRelease(now: Date = new Date()): string {
  const run = nextBidRun(now);
  return new Date(new Date(`${run}T00:00:00Z`).getTime() + 86_400_000).toISOString().slice(0, 10);
}

/** Net Vault Bucks spent: won bids, plus Bucks given in completed trades, minus Bucks received. */
export async function spentBy(admin: Admin, guildId: string, season: number, criticId: string): Promise<number> {
  const [{ data }, { data: trades }] = await Promise.all([
    admin.from("vault_bids").select("amount").eq("guild_id", guildId).eq("season_year", season).eq("critic_id", criticId).eq("status", "won"),
    admin
      .from("trades")
      .select("proposer_id, recipient_id, bucks_from_proposer, bucks_from_recipient")
      .eq("guild_id", guildId)
      .eq("season_year", season)
      .eq("status", "completed")
      .or(`proposer_id.eq.${criticId},recipient_id.eq.${criticId}`),
  ]);
  const bids = (data ?? []).reduce((n, b) => n + b.amount, 0);
  const traded = (trades ?? []).reduce((n, t) => {
    const gave = t.proposer_id === criticId ? t.bucks_from_proposer ?? 0 : t.bucks_from_recipient ?? 0;
    const got = t.proposer_id === criticId ? t.bucks_from_recipient ?? 0 : t.bucks_from_proposer ?? 0;
    return n + gave - got;
  }, 0);
  return bids + traded;
}

/** Vault Bucks a critic can still spend (budget minus net spending). */
export async function bucksLeft(admin: Admin, guildId: string, season: number, criticId: string, budget: number): Promise<number> {
  return budget - (await spentBy(admin, guildId, season, criticId));
}

export async function getVault(guildId: string, criticId: string, search?: string): Promise<VaultView> {
  const admin = createAdminClient();
  const guild = await getGuildSettings(admin, guildId);
  const season = guild.season_year;
  const { from, to } = seasonWindow(season);
  // Only movies that open after the next settlement can be won and still start.
  const now = await guildNow(guildId, admin);
  const winnable = firstWinnableRelease(now);
  const start = winnable > from ? winnable : from;

  let query = admin
    .from("movies")
    .select("*, movie_stats(*)")
    .gte("release_date", start)
    .lte("release_date", to)
    .gte("popularity", POOL_MIN_POPULARITY)
    .or(POOL_LANGUAGE_FILTER)
    .order("popularity", { ascending: false })
    .limit(search ? 60 : 150);
  if (search?.trim()) query = query.ilike("title", `%${search.trim()}%`);

  // Dynasty: next season's movies, for the one future spot.
  const nextWin = seasonWindow(season + 1);
  const futureQuery = guild.dynasty
    ? (() => {
        let q = admin
          .from("movies")
          .select("*, movie_stats(*)")
          .gte("release_date", nextWin.from)
          .lte("release_date", nextWin.to)
          .gte("popularity", POOL_MIN_POPULARITY)
          .or(POOL_LANGUAGE_FILTER)
          .order("popularity", { ascending: false })
          .limit(search ? 30 : 40);
        if (search?.trim()) q = q.ilike("title", `%${search.trim()}%`);
        return q;
      })()
    : Promise.resolve({ data: [] as unknown[] });

  const [{ data: movies }, rostered, roster, { data: bids }, spent, { data: won }, { data: futureMovies }] = await Promise.all([
    query,
    rosteredInGuild(admin, guildId, season),
    loadRoster(admin, guildId, criticId, season),
    admin
      .from("vault_bids")
      .select("id, add_movie_id, drop_movie_id, amount")
      .eq("guild_id", guildId)
      .eq("critic_id", criticId)
      .eq("status", "pending")
      .not("add_movie_id", "is", null),
    spentBy(admin, guildId, season, criticId),
    admin
      .from("vault_bids")
      .select("critic_id, amount, processed_at, profiles(display_name), add_movie:movies!add_movie_id(title)")
      .eq("guild_id", guildId)
      .eq("season_year", season)
      .eq("status", "won")
      .order("processed_at", { ascending: false })
      .limit(10),
    futureQuery,
  ]);

  const bidBy = new Map((bids ?? []).map((b) => [b.add_movie_id, b.amount]));
  const list = ((movies ?? []) as unknown as MovieJoin[]).filter((m) => !rostered.has(m.id)).map(withStats);

  const needed = [...new Set((bids ?? []).flatMap((b) => [b.add_movie_id, b.drop_movie_id]).filter(Boolean) as string[])];
  let extra: MovieWithStats[] = [];
  if (needed.length) {
    const { data } = await admin.from("movies").select("*, movie_stats(*)").in("id", needed);
    extra = ((data ?? []) as unknown as MovieJoin[]).map(withStats);
  }
  const byId = new Map([...list, ...extra].map((m) => [m.id, m]));

  type WonRaw = { critic_id: string; amount: number; processed_at: string | null; profiles: { display_name: string } | null; add_movie: { title: string } | null };
  // Months still to play (from the first winnable release on) where this critic has no movie.
  const startMonth = Number(start.slice(5, 7));
  const covered = new Set(roster.movies.map((rm) => releaseMonth(rm.movies!.release_date, season)).filter((x): x is number => x !== null));
  const emptyMonths = seasonMonths()
    .map((x) => x.month)
    .filter((mo) => start.slice(0, 4) === String(season) ? mo >= startMonth : true)
    .filter((mo) => !covered.has(mo));

  const futureList = ((futureMovies ?? []) as unknown as MovieJoin[]).filter((m) => !rostered.has(m.id)).map(withStats);
  return {
    futures: futureList.map((m) => ({ movie: m, month: Number((m.release_date ?? "").slice(5, 7)) || 0, fillsEmptyMonth: false, myBid: bidBy.get(m.id) ?? null })),
    hasFuture: roster.movies.some((rm) => rm.future),
    emptyMonths,
    movies: list.map((m) => {
      const month = releaseMonth(m.release_date, season) ?? 0;
      return { movie: m, month, fillsEmptyMonth: emptyMonths.includes(month), myBid: bidBy.get(m.id) ?? null };
    }),
    myBids: (bids ?? []).map((b) => ({
      id: b.id,
      amount: b.amount,
      add: byId.get(b.add_movie_id!) ?? null,
      drop: b.drop_movie_id ? byId.get(b.drop_movie_id) ?? null : null,
    })),
    recent: ((won ?? []) as unknown as WonRaw[]).map((w) => ({
      critic: w.critic_id === criticId ? "You" : w.profiles?.display_name ?? "Critic",
      title: w.add_movie?.title ?? "Movie",
      amount: w.amount,
      at: w.processed_at ?? "",
    })),
    budget: guild.vault_budget,
    spent,
    pendingTotal: (bids ?? []).reduce((n, b) => n + b.amount, 0),
    rosterCount: activeMovies(roster.movies).length,
    rosterLimit: guild.max_roster_size,
    nextBidRun: nextBidRun(now),
  };
}

async function assertDraftDone(admin: Admin, guildId: string): Promise<void> {
  const { data } = await admin.from("drafts").select("status").eq("guild_id", guildId).order("created_at", { ascending: false }).limit(1);
  if (data?.[0]?.status !== "completed") throw new Error("The Vault opens after your guild's draft.");
}

function checkDrop(roster: Awaited<ReturnType<typeof loadRoster>>, dropId: string | null | undefined, now: Date = new Date()) {
  if (!dropId) return;
  const rm = roster.movies.find((m) => m.movie_id === dropId);
  if (!rm) throw new Error("The movie you're dropping isn't on your roster.");
  if (isMovieLocked(rm.movies!.release_date, now)) throw new Error("You can't drop a movie while it's in theaters and its month is still scoring.");
}

/** Place (or replace) a blind bid on a Vault movie. */
export async function placeBid(
  guildId: string,
  criticId: string,
  addId: string,
  amount: number,
  dropId?: string | null
): Promise<void> {
  const admin = createAdminClient();
  await assertMember(admin, guildId, criticId);
  await assertDraftDone(admin, guildId);
  const guild = await getGuildSettings(admin, guildId);
  const season = guild.season_year;
  const bid = Math.floor(Number(amount));
  if (!Number.isFinite(bid) || bid < 0) throw new Error("Bids are whole Vault Bucks, $0 or more.");

  const { data: movie } = await admin.from("movies").select("id, release_date").eq("id", addId).single();
  const { from, to } = seasonWindow(season);
  const next = seasonWindow(season + 1);
  const isFuture = !!guild.dynasty && !!movie?.release_date && movie.release_date >= next.from && movie.release_date <= next.to;
  if (!movie?.release_date || (!isFuture && (movie.release_date < from || movie.release_date > to))) throw new Error("That movie isn't part of this season.");
  if (!isFuture && movie.release_date < firstWinnableRelease(await guildNow(guildId, admin))) {
    throw new Error("That movie opens before bids settle, so it couldn't score for you. Pick one opening later.");
  }

  const [rostered, roster, spent] = await Promise.all([
    rosteredInGuild(admin, guildId, season),
    loadRoster(admin, guildId, criticId, season),
    spentBy(admin, guildId, season, criticId),
  ]);
  if (rostered.has(addId)) throw new Error("Someone already has that movie.");
  if (!roster.rosterId) throw new Error("You don't have a roster yet.");
  if (isFuture && roster.movies.some((rm) => rm.future && rm.movie_id !== dropId)) throw new Error("You already have a future movie. Drop it in the same bid to swap.");
  checkDrop(roster, dropId, await guildNow(guildId, admin));
  if (!dropId && activeMovies(roster.movies).length >= guild.max_roster_size) throw new Error("Your roster is full. Pick a movie to drop if you win.");
  if (bid > guild.vault_budget - spent) throw new Error(`You only have $${guild.vault_budget - spent} Vault Bucks left.`);

  // One pending bid per movie: replace any earlier bid.
  await admin
    .from("vault_bids")
    .update({ status: "cancelled", processed_at: new Date().toISOString() })
    .eq("guild_id", guildId)
    .eq("critic_id", criticId)
    .eq("add_movie_id", addId)
    .eq("status", "pending");
  const { error } = await admin.from("vault_bids").insert({
    guild_id: guildId,
    season_year: season,
    critic_id: criticId,
    add_movie_id: addId,
    drop_movie_id: dropId ?? null,
    amount: bid,
  });
  if (error) throw new Error(error.message);
}

export async function cancelBid(guildId: string, criticId: string, bidId: string): Promise<void> {
  const admin = createAdminClient();
  await admin
    .from("vault_bids")
    .update({ status: "cancelled", processed_at: new Date().toISOString() })
    .eq("id", bidId)
    .eq("guild_id", guildId)
    .eq("critic_id", criticId)
    .eq("status", "pending");
}

/** Drop a movie now; it goes back into the Vault. */
export async function dropMovie(guildId: string, criticId: string, dropId: string): Promise<void> {
  const admin = createAdminClient();
  await assertMember(admin, guildId, criticId);
  const guild = await getGuildSettings(admin, guildId);
  const roster = await loadRoster(admin, guildId, criticId, guild.season_year);
  checkDrop(roster, dropId, await guildNow(guildId, admin));
  const { error } = await admin.from("roster_movies").delete().eq("roster_id", roster.rosterId!).eq("movie_id", dropId);
  if (error) throw new Error(error.message);
  await logDrop(guildId, criticId, dropId);
  // Bids that planned to drop this movie no longer make sense.
  await admin
    .from("vault_bids")
    .update({ status: "invalid", processed_at: new Date().toISOString() })
    .eq("guild_id", guildId)
    .eq("critic_id", criticId)
    .eq("drop_movie_id", dropId)
    .eq("status", "pending");
}

/** Worst record first (fewest wins, then fewest points) — used to break bid ties. */
export async function priorityOrder(admin: Admin, guildId: string, season: number): Promise<string[]> {
  const [{ data: members }, { data: matchups }] = await Promise.all([
    admin.from("guild_critics").select("critic_id").eq("guild_id", guildId),
    admin
      .from("matchups")
      .select("winner_id, is_final, is_bye, matchup_scores(critic_id, total_score)")
      .eq("guild_id", guildId)
      .eq("season_year", season),
  ]);
  const rec = new Map((members ?? []).map((m) => [m.critic_id, { wins: 0, pts: 0 }]));
  type M = { winner_id: string | null; is_final: boolean; is_bye: boolean; matchup_scores: Array<{ critic_id: string; total_score: number }> };
  for (const m of (matchups ?? []) as unknown as M[]) {
    if (m.is_bye) continue;
    for (const s of m.matchup_scores ?? []) {
      const r = rec.get(s.critic_id);
      if (r) r.pts += Number(s.total_score);
    }
    if (m.is_final && m.winner_id) {
      const r = rec.get(m.winner_id);
      if (r) r.wins++;
    }
  }
  return [...rec.entries()].sort((a, b) => a[1].wins - b[1].wins || a[1].pts - b[1].pts).map(([id]) => id);
}

/** Weekly bid settlement for every guild with pending bids. */
export async function processAllBids(now: Date = new Date()): Promise<{ guilds: number; awarded: number }> {
  const admin = createAdminClient();
  const { data } = await admin.from("vault_bids").select("guild_id, season_year").eq("status", "pending");
  const sims = await simGuildIds(admin);
  const keys = [...new Set((data ?? []).filter((g) => !sims.has(g.guild_id)).map((g) => `${g.guild_id}|${g.season_year}`))];
  let awarded = 0;
  for (const k of keys) {
    const [guildId, s] = k.split("|");
    awarded += await processGuildBids(admin, guildId, Number(s), now);
    awarded += await processTalentBids(admin, guildId, Number(s), now);
  }
  return { guilds: keys.length, awarded };
}

/** Settles one guild's pending bids now (the simulator calls this on its own Wednesdays). */
export async function processBidsForGuild(guildId: string, season: number, now: Date): Promise<number> {
  const admin = createAdminClient();
  return (await processGuildBids(admin, guildId, season, now)) + (await processTalentBids(admin, guildId, season, now));
}

async function processGuildBids(admin: Admin, guildId: string, season: number, now: Date): Promise<number> {
  const guild = await getGuildSettings(admin, guildId);
  const { data } = await admin
    .from("vault_bids")
    .select("*")
    .eq("guild_id", guildId)
    .eq("season_year", season)
    .eq("status", "pending")
    .not("add_movie_id", "is", null);
  const order = await priorityOrder(admin, guildId, season);
  const rank = (id: string) => {
    const i = order.indexOf(id);
    return i < 0 ? order.length : i;
  };
  const pending = [...(data ?? [])].sort(
    (a, b) => b.amount - a.amount || rank(a.critic_id) - rank(b.critic_id) || a.created_at.localeCompare(b.created_at)
  );
  const stamp = now.toISOString();
  let awarded = 0;

  for (const raw of pending) {
    const bid = { ...raw, add_movie_id: raw.add_movie_id! };
    const [rostered, roster, spent] = await Promise.all([
      rosteredInGuild(admin, guildId, season),
      loadRoster(admin, guildId, bid.critic_id, season),
      spentBy(admin, guildId, season, bid.critic_id),
    ]);
    const { data: movie } = await admin.from("movies").select("release_date").eq("id", bid.add_movie_id).single();
    const nextWin = seasonWindow(season + 1);
    const isFuture = !!guild.dynasty && !!movie?.release_date && movie.release_date >= nextWin.from && movie.release_date <= nextWin.to;
    let ok = !rostered.has(bid.add_movie_id) && !!roster.rosterId && bid.amount <= guild.vault_budget - spent;
    // One future movie per team.
    if (isFuture && roster.movies.some((rm) => rm.future && rm.movie_id !== bid.drop_movie_id)) ok = false;
    // A movie that opened before the bids settled can't score for a new owner.
    ok = ok && !isReleased(movie?.release_date ?? null, now);
    try {
      checkDrop(roster, bid.drop_movie_id, now);
    } catch {
      ok = false;
    }
    if (ok && activeMovies(roster.movies).length - (bid.drop_movie_id && activeMovies(roster.movies).some((m) => m.movie_id === bid.drop_movie_id) ? 1 : 0) >= guild.max_roster_size) ok = false;

    if (ok) {
      if (bid.drop_movie_id) {
        await admin.from("roster_movies").delete().eq("roster_id", roster.rosterId!).eq("movie_id", bid.drop_movie_id);
      }
      const { error } = await admin.from("roster_movies").insert({
        roster_id: roster.rosterId!,
        movie_id: bid.add_movie_id,
        acquired_via: "waiver",
        is_starter: null,
        future: isFuture,
      });
      ok = !error;
    }
    await admin.from("vault_bids").update({ status: ok ? "won" : "lost", processed_at: stamp }).eq("id", bid.id);
    if (ok) {
      awarded++;
      await logVaultWin(guildId, bid.critic_id, bid.add_movie_id, bid.drop_movie_id, bid.amount);
    }
  }
  return awarded;
}
