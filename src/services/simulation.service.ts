/**
 * Season simulator: a sandbox guild that replays a season from any start month
 * on its own calendar (guilds.sim_date), using real movie data. You play as a
 * real member against bots: draft live in the normal draft room (or auto-draft),
 * then move the calendar forward from the sim bar. Each jump settles Vault bids,
 * runs trades, locks lineups and scores the months that have happened.
 * The nightly job ignores simulation guilds. SERVER-ONLY.
 *
 * Caveats (it's a practice tool): bots draft with hindsight (today's popularity),
 * and stats are today's numbers, not what they were on the simulated date.
 */
import { randomUUID } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { addBotsToGuild } from "@/services/bot.service";
import { generateMatchupSchedule } from "@/services/matchup.service";
import { refreshMovieStats } from "@/services/catalog.service";
import { captureWindowStats, freezeReleasedLineups } from "@/services/lineup.service";
import { scoreMonth } from "@/services/scoring.service";
import { runPlayoffs, awardsDates, RESULT_GRACE_DAYS } from "@/services/playoff.service";
import { getTalentPool } from "@/services/draft/talent-pool.service";
import { loadRosterTalent, creditsInMonth, freezeTalentStarts, bankFinishedRoster, talentStarters } from "@/services/talent.service";
import { getVault, placeBid, processBidsForGuild, BID_DAY_UTC, BID_RUN_HOUR_UTC } from "@/services/vault.service";
import { loadRoster } from "@/services/lineup.service";
import { processDueTrades } from "@/services/trade.service";
import { logActivity } from "@/services/activity.service";
import { POOL_FILTER, POOL_MIN_POPULARITY } from "@/services/movie.service";
import { DEFAULT_SCORING_CONFIG } from "@/types/database";
import { draftPoolStart, seasonWindow, seasonMonths, MONTH_NAMES, periodStartFor } from "@/utils/season";
import { isMonthFinal, DEFAULT_BENCH_SIZE, DEFAULT_MAX_STARTERS, effectiveStarters } from "@/utils/lineup";
import { DEFAULT_TALENT, parseTalentKey, type TalentRole } from "@/utils/talent";
import { addDays, clockFor, isoDay } from "@/utils/clock";

type Admin = ReturnType<typeof createAdminClient>;

export interface SimulationInput {
  ownerId: string;
  season: number;
  startMonth: number; // 4–12
  bots: number;       // 0–11 (0 only with friends)
  talent: boolean;
  draft: "live" | "auto";
  /** Friends join with the invite code, then the owner starts the draft (no auto-start). */
  friends?: boolean;
}

/** A simulation opens on the 1st of its start month (that month counts; the pool starts the 2nd). */
function startDate(season: number, startMonth: number): string {
  return isoDay(new Date(Date.UTC(season, startMonth - 1, 1, 12)));
}

/** Last day a simulation can reach: today (no data from the future), and never past the season. */
/** How far a practice season's calendar can go: today, or the end of that season's playoffs
 * (awards season, after the Oscars). Stopping at Dec 31 left November and December unfinished
 * and the playoffs never started. */
export function simLimit(season: number): string {
  const today = isoDay(new Date());
  const end = addDays(awardsDates(season).oscars, RESULT_GRACE_DAYS + 1);
  return today < end ? today : end;
}

async function moviePool(admin: Admin, season: number, now: Date) {
  const { data } = await admin
    .from("movies")
    .select("id, popularity")
    .gte("release_date", draftPoolStart(season, now))
    .lte("release_date", seasonWindow(season).to)
    .gte("popularity", POOL_MIN_POPULARITY)
    .or(POOL_FILTER)
    .order("popularity", { ascending: false })
    .limit(500);
  return data ?? [];
}

/** Creates a simulation guild with you + bots. Returns its id; live drafts start from the Draft tab. */
export async function createSimulation(input: SimulationInput): Promise<string> {
  const admin = createAdminClient();
  const { season, startMonth } = input;
  if (startMonth < 4 || startMonth > 12) throw new Error("Start month must be April–December.");
  const simDate = startDate(season, startMonth);
  if (simDate >= simLimit(season)) throw new Error("That start month hasn't happened yet. Pick an earlier one.");
  const botCount = Math.max(input.friends ? 0 : 1, Math.min(11, Math.floor(input.bots || 0)));
  if (input.friends && input.draft === "auto") throw new Error("Playing with friends needs a live draft so everyone can pick.");
  const now = clockFor(simDate);

  const months = seasonMonths().map((m) => m.month).filter((m) => m >= startMonth);
  const movieRounds = months.length + DEFAULT_BENCH_SIZE;
  const critics = Math.max(2, botCount + 1);
  const movies = await moviePool(admin, season, now);
  if (movies.length < movieRounds * critics) {
    throw new Error(
      `Only ${movies.length} ${season} movies from ${MONTH_NAMES[startMonth - 1]} on are loaded; this needs ${movieRounds * critics}. Use fewer bots or a later start.`
    );
  }

  const { data: guild, error } = await admin
    .from("guilds")
    .insert({
      auto_fill: true,
      name: `Sim · ${MONTH_NAMES[startMonth - 1]} ${season}`,
      description: input.friends
        ? `Replay of the ${season} season from ${MONTH_NAMES[startMonth - 1]}. Share the invite code, draft together, then the commissioner moves the calendar a month at a time and real results score it.`
        : `Practice season starting ${MONTH_NAMES[startMonth - 1]} ${season}. Use the sim bar to move the calendar.`,
      season_year: season,
      draft_format: "snake",
      max_roster_size: movieRounds,
      max_starters_per_month: DEFAULT_MAX_STARTERS,
      owner_id: input.ownerId,
      invite_code: `SIM-${randomUUID().slice(0, 6).toUpperCase()}`,
      is_active: true,
      is_simulation: true,
      sim_date: simDate,
      talent_enabled: input.talent,
      scoring_config: DEFAULT_SCORING_CONFIG,
    })
    .select("id")
    .single();
  if (error || !guild) throw new Error(error?.message ?? "Couldn't create the simulation.");
  const guildId = guild.id;
  const { error: mErr } = await admin.from("guild_critics").insert({ guild_id: guildId, critic_id: input.ownerId, role: "owner" });
  if (mErr) throw new Error(mErr.message);
  if (botCount > 0) {
    const bots = await addBotsToGuild(guildId, botCount);
    if (bots.error && bots.added === 0) throw new Error(bots.error);
  }

  const { data: members } = await admin.from("guild_critics").select("critic_id").eq("guild_id", guildId);
  const order = (members ?? []).map((m) => m.critic_id).sort(() => Math.random() - 0.5);
  const actorPicks = input.talent ? DEFAULT_TALENT.actorPicks : 0;
  const directorPicks = input.talent ? DEFAULT_TALENT.directorPicks : 0;
  const rounds = movieRounds + actorPicks + directorPicks;

  if (input.draft === "live") {
    // A normal pending draft: start it from the Draft tab and pick against the bots.
    const { error: dErr } = await admin.from("drafts").insert({
      guild_id: guildId,
      season_year: season,
      draftable_type: "movie",
      format: "snake",
      status: "pending",
      draft_order: order,
      rounds,
      time_per_pick_seconds: 120,
      // No start time: the owner sets the clock, order and rounds in the commissioner tools first,
      // then presses Start (with friends, once everyone has joined).
      scheduled_at: null,
      started_at: null,
      completed_at: null,
    });
    if (dErr) throw new Error(dErr.message);
    return guildId;
  }

  await autoDraft(admin, { guildId, season, now, order, movieRounds, actorPicks, directorPicks, rounds, months, movies });
  return guildId;
}

async function autoDraft(
  admin: Admin,
  p: {
    guildId: string; season: number; now: Date; order: string[]; months: number[];
    movieRounds: number; actorPicks: number; directorPicks: number; rounds: number;
    movies: Array<{ id: string }>;
  }
): Promise<void> {
  const talentPool = p.actorPicks + p.directorPicks > 0 ? await getTalentPool(p.season, p.now) : [];
  const actors = talentPool.filter((t) => t.talent.role === "actor");
  const directors = talentPool.filter((t) => t.talent.role === "director");

  const taken = new Set<string>();
  const need = new Map(p.order.map((id) => [id, { movie: p.movieRounds, actor: p.actorPicks, director: p.directorPicks }]));
  const pickFrom = <T extends { id: string }>(list: T[]) => {
    const open = list.filter((x) => !taken.has(x.id)).slice(0, 8);
    return open.length ? open[Math.floor(Math.random() * open.length)].id : null;
  };
  const picks: Array<{ critic_id: string; target: string; round: number; pick_number: number }> = [];
  for (let r = 0; r < p.rounds; r++) {
    for (const critic of r % 2 === 0 ? p.order : [...p.order].reverse()) {
      const n = need.get(critic)!;
      const talentFirst = n.movie > 0 && (n.actor > 0 || n.director > 0) && Math.random() < 0.25;
      let id: string | null = null;
      if (n.movie > 0 && !talentFirst) id = pickFrom(p.movies);
      if (!id && (n.actor > 0 || n.director > 0)) {
        const role: TalentRole = n.actor >= n.director ? "actor" : "director";
        id = pickFrom(role === "actor" ? actors : directors);
      }
      if (!id && n.movie > 0) id = pickFrom(p.movies);
      if (!id) continue;
      taken.add(id);
      const t = parseTalentKey(id);
      if (t) n[t.role]--;
      else n.movie--;
      picks.push({ critic_id: critic, target: id, round: r + 1, pick_number: picks.length + 1 });
    }
  }

  const stamp = new Date().toISOString();
  const { data: draft, error } = await admin
    .from("drafts")
    .insert({
      guild_id: p.guildId,
      season_year: p.season,
      draftable_type: "movie",
      format: "snake",
      status: "completed",
      draft_order: p.order,
      rounds: p.rounds,
      time_per_pick_seconds: 120,
      scheduled_at: stamp,
      started_at: stamp,
      completed_at: stamp,
    })
    .select("id")
    .single();
  if (error || !draft) throw new Error(error?.message ?? "Couldn't save the draft.");
  await admin.from("draft_picks").insert(
    picks.map((x) => {
      const t = parseTalentKey(x.target);
      return {
        draft_id: draft.id,
        critic_id: x.critic_id,
        movie_id: t ? null : x.target,
        person_id: t?.personId ?? null,
        talent_role: t?.role ?? null,
        round: x.round,
        pick_number: x.pick_number,
      };
    })
  );
  // Joining a guild already gives each critic a roster (a database trigger), so use those and
  // only create what's missing. (Inserting them all again failed quietly and left every team empty.)
  const { data: existing } = await admin.from("rosters").select("id, critic_id").eq("guild_id", p.guildId).eq("season_year", p.season);
  const have = new Set((existing ?? []).map((r) => r.critic_id));
  const missing = p.order.filter((c) => !have.has(c));
  const { data: made, error: rErr } = missing.length
    ? await admin.from("rosters").insert(missing.map((critic_id) => ({ guild_id: p.guildId, critic_id, season_year: p.season }))).select("id, critic_id")
    : { data: [] as Array<{ id: string; critic_id: string }>, error: null };
  if (rErr) throw new Error(`Couldn't set up the teams: ${rErr.message}`);
  const rosterOf = new Map([...(existing ?? []), ...(made ?? [])].map((r) => [r.critic_id, r.id]));
  const moviePicks = picks.filter((x) => !parseTalentKey(x.target));
  const talentPicks = picks.filter((x) => parseTalentKey(x.target));
  if (moviePicks.length) {
    const { error } = await admin.from("roster_movies").insert(
      moviePicks.map((x) => ({ roster_id: rosterOf.get(x.critic_id)!, movie_id: x.target, acquired_via: "draft" as const, is_starter: null }))
    );
    if (error) throw new Error(`Couldn't fill the teams: ${error.message}`);
  }
  if (talentPicks.length) {
    const { error } = await admin.from("roster_people").insert(
      talentPicks.map((x) => {
        const t = parseTalentKey(x.target)!;
        return { roster_id: rosterOf.get(x.critic_id)!, person_id: t.personId, role: t.role, acquired_via: "draft" };
      })
    );
    if (error) throw new Error(`Couldn't add actors and directors: ${error.message}`);
  }
  await generateMatchupSchedule(p.guildId, p.order, p.season, admin, { months: p.months });
  await logActivity(p.guildId, null, "draft_completed", "The draft is complete. Set your lineups, then use the sim bar to play the season.");
  await syncStats(admin, p.guildId, p.season, clockFor(addDays(isoDay(p.now), 40)));
}

/** Loads real stats for this guild's movies (and its actors'/directors' movies) that open by `until`. */
async function syncStats(admin: Admin, guildId: string, season: number, until: Date): Promise<number> {
  const { data: rosters } = await admin.from("rosters").select("id").eq("guild_id", guildId).eq("season_year", season);
  const rosterIds = (rosters ?? []).map((r) => r.id);
  if (!rosterIds.length) return 0;
  const { data: rm } = await admin.from("roster_movies").select("movie_id").in("roster_id", rosterIds);
  const talentMap = await loadRosterTalent(admin, rosterIds);
  const talentMovies = [...talentMap.values()]
    .flat()
    .flatMap((t) => seasonMonths().flatMap(({ month }) => creditsInMonth(t, month, season).map((c) => c.movie_id)));
  const ids = [...new Set([...(rm ?? []).map((r) => r.movie_id), ...talentMovies])];
  if (!ids.length) return 0;

  // Only movies that have opened, and whose stats are missing or more than a day old.
  const limit = isoDay(until);
  const [{ data: movies }, { data: stats }] = await Promise.all([
    admin.from("movies").select("id, release_date").in("id", ids).lte("release_date", limit),
    admin.from("movie_stats").select("movie_id, updated_at").in("movie_id", ids),
  ]);
  const fresh = new Set(
    (stats ?? []).filter((s) => Date.now() - new Date(s.updated_at).getTime() < 86_400_000).map((s) => s.movie_id)
  );
  const due = (movies ?? []).map((m) => m.id).filter((id) => !fresh.has(id));
  if (due.length) await refreshMovieStats(due);
  await captureWindowStats(ids);
  return due.length;
}

/** First bid settlement (Wednesday 10:00 UTC) after `from` and on or before `to`, if any. */
function bidRunBetween(from: string, to: string): Date | null {
  for (let d = addDays(from, 1); d <= to; d = addDays(d, 1)) {
    const day = new Date(`${d}T12:00:00Z`);
    if (day.getUTCDay() === BID_DAY_UTC) return new Date(`${d}T${String(BID_RUN_HOUR_UTC).padStart(2, "0")}:30:00Z`);
  }
  return null;
}

export type AdvanceStep = "week" | "month" | "end";

/** Moves a simulation forward and plays out everything that happens on the way. */
export async function advanceSimulation(guildId: string, userId: string, step: AdvanceStep): Promise<{ date: string; note: string }> {
  const admin = createAdminClient();
  const { data: guild } = await admin.from("guilds").select("owner_id, season_year, is_simulation, sim_date").eq("id", guildId).single();
  if (!guild?.is_simulation || !guild.sim_date) throw new Error("This isn't a simulation.");
  if (guild.owner_id !== userId) throw new Error("Only the person running this simulation can move its calendar.");
  const { data: drafts } = await admin.from("drafts").select("status").eq("guild_id", guildId).order("created_at", { ascending: false }).limit(1);
  if (drafts?.[0]?.status !== "completed") throw new Error("Finish the draft first.");

  const season = guild.season_year;
  const from = guild.sim_date.slice(0, 10);
  const max = simLimit(season);
  if (from >= max) throw new Error(max === isoDay(new Date()) ? "You've caught up to today. Real results only go this far." : "This season is complete, playoffs included.");
  let to: string;
  if (step === "week") to = addDays(from, 7);
  else if (step === "month") {
    const d = new Date(`${from}T12:00:00Z`);
    to = isoDay(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1, 12)));
  } else to = max;
  if (to > max) to = max;
  const now = clockFor(to);

  // 0. Bots set their lineups like a player would (their best movie and talent each month), so
  // they score in leagues where empty spots don't fill themselves.
  await startBotLineups(guildId, season).catch(() => {});
  // Move the guild's clock first: scoring reads it to decide which movies have opened. (Updating it
  // last scored every month past the old date as zero, and "Jump to today" then locked those in.)
  await admin.from("guilds").update({ sim_date: to }).eq("id", guildId);
  // 1. Vault bids settle on the first Wednesday along the way.
  const bidRun = bidRunBetween(from, to);
  let awarded = 0;
  if (bidRun) {
    await startBotBids(guildId, season, now).catch(() => {});
    awarded = await processBidsForGuild(guildId, season, bidRun);
  }
  // 2. Accepted trades go through (no 24-hour wait on a simulated calendar).
  const traded = await processDueTrades(guildId, now, { skipReview: true });
  // 3. Real numbers for everything that has opened, then lock lineups for what's in theaters.
  await syncStats(admin, guildId, season, now);
  await freezeReleasedLineups(season, { now, guildId });
  await freezeTalentStarts(season, { now, guildId });
  await bankFinishedRoster(season, { now, guildId });
  // 4. Score every scheduled month that has started; lock the ones that are over.
  const { data: open } = await admin.from("matchups").select("month").eq("guild_id", guildId).eq("season_year", season).eq("is_final", false);
  let finals = 0;
  for (const month of [...new Set((open ?? []).map((m) => m.month))].sort((a, b) => a - b)) {
    if (periodStartFor(season, month) > to) continue;
    const final = isMonthFinal(season, month, now);
    await scoreMonth(season, month, { final, guildId });
    if (final) finals++;
  }
  // 5. Playoffs, once the whole regular season is final.
  await runPlayoffs(now, guildId);

  const parts = [`Moved to ${new Date(`${to}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}.`];
  if (awarded) parts.push(`${awarded} Vault claim${awarded === 1 ? "" : "s"} went through.`);
  if (traded) parts.push(`${traded} trade${traded === 1 ? "" : "s"} went through.`);
  if (finals) parts.push(`${finals} month${finals === 1 ? "" : "s"} locked in.`);
  const note = parts.join(" ");
  await logActivity(guildId, null, "note", `Simulation: ${note}`);
  return { date: to, note };
}

/** Deletes a simulation guild and its bots. */
export async function deleteSimulation(guildId: string, userId: string, isAdmin = false): Promise<void> {
  const admin = createAdminClient();
  const { data: g } = await admin.from("guilds").select("is_simulation, owner_id").eq("id", guildId).single();
  if (!g?.is_simulation) throw new Error("Only simulations can be deleted here.");
  if (g.owner_id !== userId && !isAdmin) throw new Error("Only the person running this simulation can delete it.");
  const { data: botRows } = await admin
    .from("guild_critics")
    .select("critic_id, profiles!inner(is_bot)")
    .eq("guild_id", guildId)
    .eq("profiles.is_bot", true);
  const { error } = await admin.from("guilds").delete().eq("id", guildId);
  if (error) throw new Error(error.message);
  for (const b of botRows ?? []) await admin.auth.admin.deleteUser(b.critic_id);
}

/** All simulations, newest first (admin page). */
export async function listSimulations() {
  const admin = createAdminClient();
  const { data } = await admin
    .from("guilds")
    .select("id, name, season_year, sim_date, created_at, owner_id, profiles:owner_id(display_name)")
    .eq("is_simulation", true)
    .order("created_at", { ascending: false });
  return (data ?? []) as unknown as Array<{
    id: string; name: string; season_year: number; sim_date: string | null; created_at: string; owner_id: string;
    profiles: { display_name: string } | null;
  }>;
}

/** Bots start their most anticipated movies and talent each month (only where nothing's set yet). */
async function startBotLineups(guildId: string, season: number): Promise<void> {
  const admin = createAdminClient();
  const [{ data: g }, { data: rosters }] = await Promise.all([
    admin.from("guilds").select("max_starters_per_month, talent_enabled, actor_slots, director_slots").eq("id", guildId).single(),
    admin
      .from("rosters")
      .select("id, profiles!inner(is_bot), roster_movies(movie_id, is_starter, movies(release_date, popularity))")
      .eq("guild_id", guildId)
      .eq("season_year", season)
      .eq("profiles.is_bot", true),
  ]);
  type R = { id: string; roster_movies: Array<{ movie_id: string; is_starter: boolean | null; movies: { release_date: string | null; popularity: number | null } | null }> };
  const bots = (rosters ?? []) as unknown as R[];
  if (!bots.length) return;
  const max = g?.max_starters_per_month ?? DEFAULT_MAX_STARTERS;
  const months = seasonMonths().map((m) => m.month);
  for (const r of bots) {
    const input = r.roster_movies.filter((rm) => rm.movies).map((rm) => ({ movie_id: rm.movie_id, release_date: rm.movies!.release_date, popularity: rm.movies!.popularity, is_starter: rm.is_starter }));
    const start = months.flatMap((m) => [...effectiveStarters(input, m, max, season, true)]).filter((id) => input.find((x) => x.movie_id === id)?.is_starter == null);
    if (start.length) await admin.from("roster_movies").update({ is_starter: true }).eq("roster_id", r.id).in("movie_id", start);
  }
  if (g?.talent_enabled === false) return;
  const [talentMap, { data: starts }] = await Promise.all([
    loadRosterTalent(admin, bots.map((r) => r.id)),
    admin.from("talent_starts").select("roster_id, month, role").in("roster_id", bots.map((r) => r.id)),
  ]);
  const rows: Array<{ roster_id: string; month: number; role: TalentRole; person_id: string }> = [];
  for (const r of bots) {
    const talent = talentMap.get(r.id) ?? [];
    for (const month of months) {
      for (const role of ["actor", "director"] as const) {
        const slots = role === "actor" ? g?.actor_slots ?? DEFAULT_TALENT.actorSlots : g?.director_slots ?? DEFAULT_TALENT.directorSlots;
        if (slots <= 0 || (starts ?? []).some((x) => x.roster_id === r.id && x.month === month && x.role === role)) continue;
        for (const t of talentStarters(talent, [], month, role, slots, season, true)) rows.push({ roster_id: r.id, month, role, person_id: t.person_id });
      }
    }
  }
  if (rows.length) await admin.from("talent_starts").insert(rows);
}

/**
 * Bots work the Vault like a player: a bid on the most anticipated movie for a month they have
 * nothing in (sometimes just the best movie left), sized to how much they need it, dropping their
 * weakest movie still to open (from a month they have extra) when the roster is full.
 */
async function startBotBids(guildId: string, season: number, now: Date): Promise<number> {
  const admin = createAdminClient();
  const { data: bots } = await admin
    .from("guild_critics")
    .select("critic_id, profiles!inner(is_bot)")
    .eq("guild_id", guildId)
    .eq("profiles.is_bot", true);
  const today = isoDay(now);
  let placed = 0;
  for (const b of bots ?? []) {
    try {
      const v = await getVault(guildId, b.critic_id);
      if (v.myBids.length) continue;
      const target = v.movies.find((m) => m.fillsEmptyMonth) ?? (Math.random() < 0.3 ? v.movies[0] : undefined);
      if (!target) continue;
      const left = v.budget - v.spent - v.pendingTotal;
      if (left <= 0) continue;
      const amount = Math.max(1, Math.min(left, Math.round((target.fillsEmptyMonth ? 0.15 : 0.05) * v.budget + Math.random() * 4)));
      let drop: string | null = null;
      if (v.rosterCount >= v.rosterLimit) {
        const { movies } = await loadRoster(admin, guildId, b.critic_id, season);
        const open = movies.filter((rm) => !rm.future && !rm.banked_at && (rm.movies?.release_date ?? "") > today);
        const byMonth = new Map<string, number>();
        for (const rm of open) byMonth.set((rm.movies!.release_date ?? "").slice(5, 7), (byMonth.get((rm.movies!.release_date ?? "").slice(5, 7)) ?? 0) + 1);
        const weakest = [...open].sort(
          (a, c) =>
            (byMonth.get((c.movies!.release_date ?? "").slice(5, 7))! > 1 ? 1 : 0) - (byMonth.get((a.movies!.release_date ?? "").slice(5, 7))! > 1 ? 1 : 0) ||
            (a.movies!.popularity ?? 0) - (c.movies!.popularity ?? 0),
        )[0];
        if (!weakest) continue;
        drop = weakest.movie_id;
      }
      await placeBid(guildId, b.critic_id, target.movie.id, amount, drop);
      placed++;
    } catch {
      /* a bid the Vault won't take (budget, timing): skip this bot this week */
    }
  }
  return placed;
}
