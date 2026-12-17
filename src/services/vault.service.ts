/**
 * The Vault: free agency and waivers.
 *
 *  • Free agents: any season movie not on a roster in the guild and not on
 *    waivers. Add instantly (drop one first if your roster is full).
 *  • Waivers: a dropped movie can only be CLAIMED until the next weekly
 *    waiver run (Wednesdays). Claims go to the critic lowest in the
 *    standings; each winner drops to the back of the line. Then everything
 *    left on waivers becomes a free agent.
 *  • Locked movies (in theaters, month not final) can't be added or dropped.
 * SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { withStats, POOL_LANGUAGE_FILTER, POOL_MIN_POPULARITY } from "@/services/movie.service";
import { assertMember, getGuildSettings, loadRoster } from "@/services/lineup.service";
import type { Movie, MovieStats, MovieWithStats } from "@/types";
import { isMovieLocked, isReleased } from "@/utils/lineup";
import { seasonWindow } from "@/utils/season";

type Admin = ReturnType<typeof createAdminClient>;
type MovieJoin = Movie & { movie_stats?: MovieStats | MovieStats[] | null };

export const WAIVER_DAY_UTC = 3; // Wednesday

export interface VaultMovie {
  movie: MovieWithStats;
  locked: boolean;
  onWaivers: boolean;
  myClaim: boolean;
}

export interface VaultView {
  freeAgents: VaultMovie[];
  waivers: VaultMovie[];
  myClaims: Array<{ id: string; add: MovieWithStats | null; drop: MovieWithStats | null }>;
  rosterCount: number;
  rosterLimit: number;
  nextWaiverRun: string;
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

async function waiverIds(admin: Admin, guildId: string, seasonYear: number): Promise<Set<string>> {
  const { data } = await admin.from("guild_waivers").select("movie_id").eq("guild_id", guildId).eq("season_year", seasonYear);
  return new Set((data ?? []).map((w) => w.movie_id));
}

export function nextWaiverRun(now: Date = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const add = (WAIVER_DAY_UTC - d.getUTCDay() + 7) % 7 || 7;
  d.setUTCDate(d.getUTCDate() + add);
  return d.toISOString().slice(0, 10);
}

export async function getVault(guildId: string, criticId: string, search?: string): Promise<VaultView> {
  const admin = createAdminClient();
  const guild = await getGuildSettings(admin, guildId);
  const season = guild.season_year;
  const { from, to } = seasonWindow(season);

  let query = admin
    .from("movies")
    .select("*, movie_stats(*)")
    .gte("release_date", from)
    .lte("release_date", to)
    .gte("popularity", POOL_MIN_POPULARITY)
    .or(POOL_LANGUAGE_FILTER)
    .order("popularity", { ascending: false })
    .limit(search ? 60 : 150);
  if (search?.trim()) query = query.ilike("title", `%${search.trim()}%`);

  const [{ data: movies }, rostered, onWaivers, roster, { data: claims }] = await Promise.all([
    query,
    rosteredInGuild(admin, guildId, season),
    waiverIds(admin, guildId, season),
    loadRoster(admin, guildId, criticId, season),
    admin
      .from("waiver_claims")
      .select("id, add_movie_id, drop_movie_id")
      .eq("guild_id", guildId)
      .eq("critic_id", criticId)
      .eq("status", "pending"),
  ]);

  const claimed = new Set((claims ?? []).map((c) => c.add_movie_id));
  const list = ((movies ?? []) as unknown as MovieJoin[]).filter((m) => !rostered.has(m.id)).map(withStats);
  const toVault = (m: MovieWithStats): VaultMovie => ({
    movie: m,
    locked: isMovieLocked(m.release_date),
    onWaivers: onWaivers.has(m.id),
    myClaim: claimed.has(m.id),
  });

  // Waiver movies may fall outside the popularity filter — load any missing ones.
  const missing = [...onWaivers].filter((id) => !list.some((m) => m.id === id));
  let extra: MovieWithStats[] = [];
  const claimMovieIds = (claims ?? []).flatMap((c) => [c.add_movie_id, c.drop_movie_id]).filter(Boolean) as string[];
  const needed = [...new Set([...missing, ...claimMovieIds])];
  if (needed.length) {
    const { data } = await admin.from("movies").select("*, movie_stats(*)").in("id", needed);
    extra = ((data ?? []) as unknown as MovieJoin[]).map(withStats);
  }
  const byId = new Map([...list, ...extra].map((m) => [m.id, m]));

  return {
    freeAgents: list.filter((m) => !onWaivers.has(m.id)).map(toVault),
    waivers: [...onWaivers].map((id) => byId.get(id)).filter((m): m is MovieWithStats => !!m).map(toVault),
    myClaims: (claims ?? []).map((c) => ({
      id: c.id,
      add: byId.get(c.add_movie_id) ?? null,
      drop: c.drop_movie_id ? byId.get(c.drop_movie_id) ?? null : null,
    })),
    rosterCount: roster.movies.length,
    rosterLimit: guild.max_roster_size,
    nextWaiverRun: nextWaiverRun(),
  };
}

async function assertSeasonMovie(admin: Admin, movieId: string, seasonYear: number): Promise<{ release_date: string | null }> {
  const { data } = await admin.from("movies").select("id, release_date").eq("id", movieId).single();
  const { from, to } = seasonWindow(seasonYear);
  if (!data || !data.release_date || data.release_date < from || data.release_date > to) {
    throw new Error("That movie isn't part of this season.");
  }
  return data;
}

async function assertDraftDone(admin: Admin, guildId: string): Promise<void> {
  const { data } = await admin.from("drafts").select("status").eq("guild_id", guildId).order("created_at", { ascending: false }).limit(1);
  if (data?.[0]?.status !== "completed") throw new Error("The Vault opens after your guild's draft.");
}

/** Validates a drop and returns its roster id. */
function checkDrop(roster: Awaited<ReturnType<typeof loadRoster>>, dropId: string | null | undefined) {
  if (!dropId) return;
  const rm = roster.movies.find((m) => m.movie_id === dropId);
  if (!rm) throw new Error("The movie you're dropping isn't on your roster.");
  if (isMovieLocked(rm.movies!.release_date)) throw new Error("You can't drop a movie while it's in theaters and its month is still scoring.");
}

/** Add a free agent now (optionally dropping one of yours). */
export async function addFreeAgent(guildId: string, criticId: string, addId: string, dropId?: string | null): Promise<void> {
  const admin = createAdminClient();
  await assertMember(admin, guildId, criticId);
  await assertDraftDone(admin, guildId);
  const guild = await getGuildSettings(admin, guildId);
  const season = guild.season_year;
  const movie = await assertSeasonMovie(admin, addId, season);
  if (isMovieLocked(movie.release_date)) throw new Error("That movie is in theaters right now — it unlocks once its month is final.");

  const [rostered, onWaivers, roster] = await Promise.all([
    rosteredInGuild(admin, guildId, season),
    waiverIds(admin, guildId, season),
    loadRoster(admin, guildId, criticId, season),
  ]);
  if (rostered.has(addId)) throw new Error("Someone already has that movie.");
  if (onWaivers.has(addId)) throw new Error("That movie is on waivers — put in a claim instead.");
  checkDrop(roster, dropId);
  if (!roster.rosterId) throw new Error("You don't have a roster yet.");
  if (roster.movies.length - (dropId ? 1 : 0) >= guild.max_roster_size) {
    throw new Error("Your roster is full. Pick a movie to drop.");
  }

  if (dropId) await dropToWaivers(admin, guildId, season, roster.rosterId, criticId, dropId);
  const { error } = await admin
    .from("roster_movies")
    .insert({ roster_id: roster.rosterId, movie_id: addId, acquired_via: "waiver", is_starter: isReleased(movie.release_date) ? false : null });
  if (error) throw new Error(error.message.includes("another roster") ? "Someone just grabbed that movie." : error.message);
}

/** Drop a movie (it goes on waivers until the next weekly run). */
export async function dropMovie(guildId: string, criticId: string, dropId: string): Promise<void> {
  const admin = createAdminClient();
  await assertMember(admin, guildId, criticId);
  const guild = await getGuildSettings(admin, guildId);
  const roster = await loadRoster(admin, guildId, criticId, guild.season_year);
  checkDrop(roster, dropId);
  await dropToWaivers(admin, guildId, guild.season_year, roster.rosterId!, criticId, dropId);
}

async function dropToWaivers(admin: Admin, guildId: string, season: number, rosterId: string, criticId: string, movieId: string) {
  const { error } = await admin.from("roster_movies").delete().eq("roster_id", rosterId).eq("movie_id", movieId);
  if (error) throw new Error(error.message);
  await admin
    .from("guild_waivers")
    .upsert({ guild_id: guildId, season_year: season, movie_id: movieId, dropped_by: criticId }, { onConflict: "guild_id,season_year,movie_id" });
  // Any claims that planned to drop this movie no longer make sense.
  await admin.from("waiver_claims").update({ status: "invalid", processed_at: new Date().toISOString() })
    .eq("guild_id", guildId).eq("critic_id", criticId).eq("drop_movie_id", movieId).eq("status", "pending");
}

export async function claimWaiver(guildId: string, criticId: string, addId: string, dropId?: string | null): Promise<void> {
  const admin = createAdminClient();
  await assertMember(admin, guildId, criticId);
  const guild = await getGuildSettings(admin, guildId);
  const season = guild.season_year;
  const [onWaivers, roster] = await Promise.all([waiverIds(admin, guildId, season), loadRoster(admin, guildId, criticId, season)]);
  if (!onWaivers.has(addId)) throw new Error("That movie isn't on waivers anymore.");
  checkDrop(roster, dropId);
  if (!dropId && roster.movies.length >= guild.max_roster_size) throw new Error("Your roster is full. Pick a movie to drop.");
  const { error } = await admin.from("waiver_claims").insert({
    guild_id: guildId,
    season_year: season,
    critic_id: criticId,
    add_movie_id: addId,
    drop_movie_id: dropId ?? null,
  });
  if (error) throw new Error(error.code === "23505" ? "You already claimed that movie." : error.message);
}

export async function cancelClaim(guildId: string, criticId: string, claimId: string): Promise<void> {
  const admin = createAdminClient();
  await admin
    .from("waiver_claims")
    .update({ status: "cancelled", processed_at: new Date().toISOString() })
    .eq("id", claimId)
    .eq("guild_id", guildId)
    .eq("critic_id", criticId)
    .eq("status", "pending");
}

/** Worst record first (fewest wins, then fewest points). */
async function waiverOrder(admin: Admin, guildId: string, season: number): Promise<string[]> {
  const [{ data: members }, { data: matchups }] = await Promise.all([
    admin.from("guild_critics").select("critic_id").eq("guild_id", guildId),
    admin.from("matchups").select("critic_a_id, critic_b_id, winner_id, is_final, is_bye, matchup_scores(critic_id, total_score)")
      .eq("guild_id", guildId).eq("season_year", season),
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

/** Weekly waiver run for every guild (call from the daily job on WAIVER_DAY_UTC). */
export async function processAllWaivers(now: Date = new Date()): Promise<{ guilds: number; awarded: number }> {
  const admin = createAdminClient();
  const [{ data: claimGuilds }, { data: waiverGuilds }] = await Promise.all([
    admin.from("waiver_claims").select("guild_id, season_year").eq("status", "pending"),
    admin.from("guild_waivers").select("guild_id, season_year"),
  ]);
  const keys = [...new Set([...(claimGuilds ?? []), ...(waiverGuilds ?? [])].map((g) => `${g.guild_id}|${g.season_year}`))];
  let awarded = 0;
  for (const k of keys) {
    const [guildId, s] = k.split("|");
    awarded += await processGuildWaivers(admin, guildId, Number(s), now);
  }
  return { guilds: keys.length, awarded };
}

async function processGuildWaivers(admin: Admin, guildId: string, season: number, now: Date): Promise<number> {
  const guild = await getGuildSettings(admin, guildId);
  const { data: claims } = await admin
    .from("waiver_claims")
    .select("*")
    .eq("guild_id", guildId)
    .eq("season_year", season)
    .eq("status", "pending")
    .order("created_at", { ascending: true });
  const pending = [...(claims ?? [])];
  const order = await waiverOrder(admin, guildId, season);
  const stamp = now.toISOString();
  let awarded = 0;

  // Rounds: in priority order, each critic gets their oldest still-valid claim; winners go to the back.
  let progress = true;
  while (pending.length && progress) {
    progress = false;
    for (const criticId of [...order]) {
      const mine = pending.filter((c) => c.critic_id === criticId);
      for (const claim of mine) {
        pending.splice(pending.indexOf(claim), 1);
        const ok = await tryAward(admin, guild, season, claim);
        await admin.from("waiver_claims").update({ status: ok ? "won" : "lost", processed_at: stamp }).eq("id", claim.id);
        if (ok) {
          awarded++;
          order.splice(order.indexOf(criticId), 1);
          order.push(criticId);
          progress = true;
          break;
        }
      }
    }
  }
  for (const c of pending) await admin.from("waiver_claims").update({ status: "lost", processed_at: stamp }).eq("id", c.id);
  // Whatever is left on waivers becomes a free agent.
  await admin.from("guild_waivers").delete().eq("guild_id", guildId).eq("season_year", season);
  return awarded;
}

async function tryAward(
  admin: Admin,
  guild: Awaited<ReturnType<typeof getGuildSettings>>,
  season: number,
  claim: { critic_id: string; add_movie_id: string; drop_movie_id: string | null }
): Promise<boolean> {
  const [onWaivers, rostered, roster] = await Promise.all([
    waiverIds(admin, guild.id, season),
    rosteredInGuild(admin, guild.id, season),
    loadRoster(admin, guild.id, claim.critic_id, season),
  ]);
  if (!onWaivers.has(claim.add_movie_id) || rostered.has(claim.add_movie_id) || !roster.rosterId) return false;
  try {
    checkDrop(roster, claim.drop_movie_id);
  } catch {
    return false;
  }
  if (roster.movies.length - (claim.drop_movie_id ? 1 : 0) >= guild.max_roster_size) return false;
  if (claim.drop_movie_id) {
    await admin.from("roster_movies").delete().eq("roster_id", roster.rosterId).eq("movie_id", claim.drop_movie_id);
    // The dropped movie becomes a free agent right away (this run clears waivers).
  }
  const { data: added } = await admin.from("movies").select("release_date").eq("id", claim.add_movie_id).single();
  const { error } = await admin.from("roster_movies").insert({
    roster_id: roster.rosterId,
    movie_id: claim.add_movie_id,
    acquired_via: "waiver",
    is_starter: isReleased(added?.release_date ?? null) ? false : null,
  });
  if (error) return false;
  await admin.from("guild_waivers").delete().eq("guild_id", guild.id).eq("season_year", season).eq("movie_id", claim.add_movie_id);
  return true;
}
