import { guildNow, simGuildIds } from "@/services/clock.service";
/**
 * Talent lineups and scoring helpers. SERVER-ONLY.
 *
 *  • Each month a critic has actor_slots + director_slots talent slots.
 *  • A talent can fill a month's slot only if they have a qualifying movie releasing
 *    that month (actors top-2 billed, directors).
 *  • Explicit choices (talent_starts) come first, then the most anticipated
 *    (highest-popularity qualifying movie that month) fill the rest.
 *  • A month's talent lineup locks when the first qualifying movie among your
 *    candidates opens; the daily job then freezes the automatic choices.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { seasonWindow } from "@/utils/season";
import { assertMember, getGuildSettings } from "@/services/lineup.service";
import { isMonthFinal, isReleased, releaseMonth } from "@/utils/lineup";
import { SCORING_BILLING_MAX, DEFAULT_TALENT, type TalentRole } from "@/utils/talent";
import { seasonMonths } from "@/utils/season";

type Admin = ReturnType<typeof createAdminClient>;

export interface TalentCredit {
  movie_id: string;
  title: string;
  release_date: string | null;
  popularity: number;
  billing: number;
}

export interface RosterTalent {
  person_id: string;
  role: TalentRole;
  name: string;
  profile_url: string | null;
  credits: TalentCredit[]; // scoring credits only (in this role)
}

/** Talent on a set of rosters with their scoring credits (any season; filter by month later). */
export async function loadRosterTalent(admin: Admin, rosterIds: string[]): Promise<Map<string, RosterTalent[]>> {
  const out = new Map<string, RosterTalent[]>();
  if (!rosterIds.length) return out;
  const { data: rp } = await admin
    .from("roster_people")
    .select("roster_id, person_id, role, people(name, profile_url)")
    .in("roster_id", rosterIds);
  type RP = { roster_id: string; person_id: string; role: TalentRole; people: { name: string; profile_url: string | null } | null };
  const rows = (rp ?? []) as unknown as RP[];
  const personIds = [...new Set(rows.map((r) => r.person_id))];
  const { data: credits } = personIds.length
    ? await admin
        .from("movie_credits")
        .select("person_id, role, billing, movies(id, title, release_date, popularity, original_language)")
        .in("person_id", personIds)
        .lte("billing", SCORING_BILLING_MAX)
    : { data: [] };
  type CR = { person_id: string; role: TalentRole; billing: number; movies: { id: string; title: string; release_date: string | null; popularity: number; original_language: string | null } | null };
  const creditRows = (credits ?? []) as unknown as CR[];
  for (const r of rows) {
    const list = out.get(r.roster_id) ?? [];
    list.push({
      person_id: r.person_id,
      role: r.role,
      name: r.people?.name ?? "Talent",
      profile_url: r.people?.profile_url ?? null,
      credits: creditRows
        // Only English-language movies count, same as the draft pool.
        .filter((c) => c.person_id === r.person_id && c.role === r.role && c.movies?.original_language === "en")
        .map((c) => ({
          movie_id: c.movies!.id,
          title: c.movies!.title,
          release_date: c.movies!.release_date,
          popularity: Number(c.movies!.popularity ?? 0),
          billing: c.billing,
        })),
    });
    out.set(r.roster_id, list);
  }
  return out;
}

/** This talent's qualifying movies in a season month. */
export function creditsInMonth(t: RosterTalent, month: number, seasonYear: number): TalentCredit[] {
  return t.credits.filter((c) => releaseMonth(c.release_date, seasonYear) === month);
}

/** Who fills a month's slots for one role: explicit picks first, then most anticipated. */
export function talentStarters(
  talent: RosterTalent[],
  explicit: string[],
  month: number,
  role: TalentRole,
  slots: number,
  seasonYear: number,
  autoFill = true
): RosterTalent[] {
  const eligible = talent.filter((t) => t.role === role && creditsInMonth(t, month, seasonYear).length > 0);
  const hype = (t: RosterTalent) => Math.max(...creditsInMonth(t, month, seasonYear).map((c) => c.popularity));
  const chosen = eligible.filter((t) => explicit.includes(t.person_id));
  const auto = autoFill ? eligible.filter((t) => !explicit.includes(t.person_id)).sort((a, b) => hype(b) - hype(a)) : [];
  return [...chosen, ...auto].slice(0, slots);
}

/** A month's talent lineup (for one role) locks when the first eligible candidate's movie opens. */
export function talentLocked(talent: RosterTalent[], month: number, role: TalentRole, seasonYear: number, now = new Date()): boolean {
  return talent
    .filter((t) => t.role === role)
    .some((t) => creditsInMonth(t, month, seasonYear).some((c) => isReleased(c.release_date, now)));
}

export interface TalentSlotView {
  month: number;
  role: TalentRole;
  slots: number;
  locked: boolean;
  starters: Array<{ person_id: string; name: string; profile_url: string | null; movies: TalentCredit[] }>;
  candidates: Array<{ person_id: string; name: string; movies: TalentCredit[] }>;
}

/** Talent slots per month for the My Team page. */
export async function getTalentLineup(guildId: string, criticId: string): Promise<{ enabled: boolean; months: TalentSlotView[]; roster: RosterTalent[] }> {
  const now = await guildNow(guildId);
  const admin = createAdminClient();
  const { data: guild } = await admin
    .from("guilds")
    .select("season_year, talent_enabled, actor_slots, director_slots, auto_fill")
    .eq("id", guildId)
    .single();
  if (!guild || guild.talent_enabled === false) return { enabled: false, months: [], roster: [] };
  const { data: roster } = await admin
    .from("rosters")
    .select("id")
    .eq("guild_id", guildId)
    .eq("critic_id", criticId)
    .eq("season_year", guild.season_year)
    .maybeSingle();
  if (!roster) return { enabled: true, months: [], roster: [] };
  const [talentMap, { data: starts }] = await Promise.all([
    loadRosterTalent(admin, [roster.id]),
    admin.from("talent_starts").select("month, role, person_id").eq("roster_id", roster.id),
  ]);
  const talent = talentMap.get(roster.id) ?? [];
  const months: TalentSlotView[] = [];
  for (const { month } of seasonMonths()) {
    for (const role of ["actor", "director"] as const) {
      const slots = role === "actor" ? guild.actor_slots ?? DEFAULT_TALENT.actorSlots : guild.director_slots ?? DEFAULT_TALENT.directorSlots;
      if (slots <= 0) continue;
      const explicit = (starts ?? []).filter((s) => s.month === month && s.role === role).map((s) => s.person_id);
      const starters = talentStarters(talent, explicit, month, role, slots, guild.season_year, guild.auto_fill ?? true);
      const candidates = talent.filter((t) => t.role === role && creditsInMonth(t, month, guild.season_year).length > 0);
      months.push({
        month,
        role,
        slots,
        locked: talentLocked(talent, month, role, guild.season_year, now),
        starters: starters.map((t) => ({ person_id: t.person_id, name: t.name, profile_url: t.profile_url, movies: creditsInMonth(t, month, guild.season_year) })),
        candidates: candidates.map((t) => ({ person_id: t.person_id, name: t.name, movies: creditsInMonth(t, month, guild.season_year) })),
      });
    }
  }
  return { enabled: true, months, roster: talent };
}

/** Choose who fills a month's slots for a role (replaces earlier choices for that month + role). */
export async function setTalentLineup(guildId: string, criticId: string, month: number, role: TalentRole, personIds: string[]): Promise<void> {
  const admin = createAdminClient();
  await assertMember(admin, guildId, criticId);
  const guild = await getGuildSettings(admin, guildId);
  const { data: g } = await admin.from("guilds").select("actor_slots, director_slots").eq("id", guildId).single();
  const slots = role === "actor" ? g?.actor_slots ?? 1 : g?.director_slots ?? 1;
  const ids = [...new Set(personIds)].slice(0, slots);
  const { data: roster } = await admin
    .from("rosters")
    .select("id")
    .eq("guild_id", guildId)
    .eq("critic_id", criticId)
    .eq("season_year", guild.season_year)
    .maybeSingle();
  if (!roster) throw new Error("You don't have a roster yet.");
  const talent = (await loadRosterTalent(admin, [roster.id])).get(roster.id) ?? [];
  if (talentLocked(talent, month, role, guild.season_year, await guildNow(guildId, admin))) throw new Error("This month's talent lineup is locked: a candidate's movie already opened.");
  for (const id of ids) {
    const t = talent.find((x) => x.person_id === id && x.role === role);
    if (!t) throw new Error("That person isn't on your team.");
    if (!creditsInMonth(t, month, guild.season_year).length) throw new Error(`${t.name} has no qualifying movie that month.`);
  }
  await admin.from("talent_starts").delete().eq("roster_id", roster.id).eq("month", month).eq("role", role);
  if (ids.length) await admin.from("talent_starts").insert(ids.map((person_id) => ({ roster_id: roster.id, month, role, person_id })));
}

/** Daily: once a month's talent lineup locks, freeze the automatic choices so they can't shift. */
export async function freezeTalentStarts(
  seasonYear: number,
  opts: { now?: Date; guildId?: string } = {}
): Promise<number> {
  const admin = createAdminClient();
  const now = opts.now ?? new Date();
  let rq = admin
    .from("rosters")
    .select("id, guild_id, guilds!inner(talent_enabled, actor_slots, director_slots, auto_fill)")
    .eq("season_year", seasonYear);
  if (opts.guildId) rq = rq.eq("guild_id", opts.guildId);
  const { data: rosters } = await rq;
  const sims = opts.guildId ? new Set<string>() : await simGuildIds(admin);
  type R = { id: string; guild_id: string; guilds: { talent_enabled: boolean; actor_slots: number; director_slots: number; auto_fill: boolean | null } };
  // Leagues with auto-fill off keep only what critics chose; nothing to freeze.
  const list = ((rosters ?? []) as unknown as R[]).filter((r) => r.guilds.talent_enabled !== false && r.guilds.auto_fill !== false && !sims.has(r.guild_id));
  if (!list.length) return 0;
  const talentMap = await loadRosterTalent(admin, list.map((r) => r.id));
  const { data: starts } = await admin.from("talent_starts").select("roster_id, month, role, person_id").in("roster_id", list.map((r) => r.id));
  let frozen = 0;
  for (const r of list) {
    const talent = talentMap.get(r.id) ?? [];
    if (!talent.length) continue;
    for (const { month } of seasonMonths()) {
      for (const role of ["actor", "director"] as const) {
        const slots = role === "actor" ? r.guilds.actor_slots : r.guilds.director_slots;
        if (slots <= 0 || !talentLocked(talent, month, role, seasonYear, now)) continue;
        const explicit = (starts ?? []).filter((s) => s.roster_id === r.id && s.month === month && s.role === role);
        if (explicit.length) continue;
        const auto = talentStarters(talent, [], month, role, slots, seasonYear);
        if (!auto.length) continue;
        await admin.from("talent_starts").insert(auto.map((t) => ({ roster_id: r.id, month, role, person_id: t.person_id })));
        frozen += auto.length;
      }
    }
  }
  return frozen;
}

/** Movies that matter for scoring because a rostered talent has a scoring credit on them. */
export async function getTalentMovieIds(seasonYear: number): Promise<string[]> {
  const admin = createAdminClient();
  const { data } = await admin.from("roster_people").select("person_id, rosters!inner(season_year)").eq("rosters.season_year", seasonYear);
  const ids = [...new Set((data ?? []).map((r) => r.person_id))];
  if (!ids.length) return [];
  // Only this season's movies score for talent. Since full filmographies were imported, a
  // drafted actor's whole career (680 movies vs 43 this season) was being refreshed every
  // night, which used up the daily OMDb lookups before drafted movies got theirs.
  const { from, to } = seasonWindow(seasonYear);
  const { data: credits } = await admin
    .from("movie_credits")
    .select("movie_id, movies!inner(release_date)")
    .in("person_id", ids)
    .lte("billing", SCORING_BILLING_MAX)
    .gte("movies.release_date", from)
    .lte("movies.release_date", to);
  return [...new Set((credits ?? []).map((c) => c.movie_id))];
}

/**
 * Daily roster housekeeping (frees spots for things that can't score any more):
 *  • Movies are "banked" once their month is final, or once they opened on the bench.
 *    Banked movies stay on the roster (history, playoffs) but don't take a spot.
 *  • Movies whose release moved out of the season go to Post-Production (kept, no spot);
 *    they come back if the date moves back in.
 *  • Talent is banked while every season credit's month is final (unbanked if a new one appears).
 */
export async function bankFinishedRoster(seasonYear: number, opts: { now?: Date; guildId?: string } = {}): Promise<number> {
  const admin = createAdminClient();
  const now = opts.now ?? new Date();
  let rq = admin
    .from("rosters")
    .select("id, guild_id, roster_movies(movie_id, is_starter, banked_at, post_production, movies(release_date)), roster_people(person_id, role, banked_at)")
    .eq("season_year", seasonYear);
  if (opts.guildId) rq = rq.eq("guild_id", opts.guildId);
  const { data } = await rq;
  const sims = opts.guildId ? new Set<string>() : await simGuildIds(admin);
  type R = {
    id: string;
    guild_id: string;
    roster_movies: Array<{ movie_id: string; is_starter: boolean | null; banked_at: string | null; post_production: boolean; movies: { release_date: string | null } | null }>;
    roster_people: Array<{ person_id: string; role: TalentRole; banked_at: string | null }>;
  };
  const rows = ((data ?? []) as unknown as R[]).filter((r) => !sims.has(r.guild_id));
  if (!rows.length) return 0;
  const stamp = now.toISOString();
  let changed = 0;
  for (const r of rows) {
    for (const rm of r.roster_movies) {
      const release = rm.movies?.release_date ?? null;
      const month = releaseMonth(release, seasonYear);
      const post = month === null;
      if (post !== !!rm.post_production) {
        await admin.from("roster_movies").update({ post_production: post }).eq("roster_id", r.id).eq("movie_id", rm.movie_id);
        changed++;
      }
      if (!rm.banked_at && month !== null && (isMonthFinal(seasonYear, month, now) || (isReleased(release, now) && rm.is_starter === false))) {
        await admin.from("roster_movies").update({ banked_at: stamp }).eq("roster_id", r.id).eq("movie_id", rm.movie_id);
        changed++;
      }
    }
  }
  // Talent
  const talentMap = await loadRosterTalent(admin, rows.map((r) => r.id));
  for (const r of rows) {
    for (const t of talentMap.get(r.id) ?? []) {
      const months = t.credits.map((c) => releaseMonth(c.release_date, seasonYear)).filter((m): m is number => m !== null);
      const done = months.length > 0 && months.every((m) => isMonthFinal(seasonYear, m, now));
      const row = r.roster_people.find((p) => p.person_id === t.person_id && p.role === t.role);
      if (!row || done === !!row.banked_at) continue;
      await admin.from("roster_people").update({ banked_at: done ? stamp : null }).eq("roster_id", r.id).eq("person_id", t.person_id).eq("role", t.role);
      changed++;
    }
  }
  return changed;
}
