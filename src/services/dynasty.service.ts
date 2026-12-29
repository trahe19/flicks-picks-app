/**
 * Seasons after the first. Any guild can run it back with the same members once a season is
 * complete (playoffs done). Dynasty guilds also keep their actors and directors, bring in any
 * future movie for the new season, and draft worst record first.
 *
 * Rules (locked with Tyler, 12-28):
 *  • Every actor and director carries over; movies reset and are drafted fresh.
 *  • One bench spot per team may hold a future movie from the next season. It takes a real
 *    spot, scores nothing until its own season, and a delay is the owner's risk.
 *  • Each new season opens with a rookie draft (worst record picks first).
 * SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { logActivity } from "@/services/activity.service";
import { regularStandings } from "@/services/playoff.service";
import { releaseMonth } from "@/utils/lineup";

type Admin = ReturnType<typeof createAdminClient>;

/** A season is complete once its playoffs are final (or, with no playoffs, every matchup is). */
export async function seasonComplete(admin: Admin, guildId: string, season: number): Promise<boolean> {
  const [{ data: playoffs }, { data: regular }] = await Promise.all([
    admin.from("playoff_matchups").select("is_final").eq("guild_id", guildId).eq("season_year", season),
    admin.from("matchups").select("is_final").eq("guild_id", guildId).eq("season_year", season),
  ]);
  if ((playoffs ?? []).length) return (playoffs ?? []).every((m) => m.is_final);
  return (regular ?? []).length > 0 && (regular ?? []).every((m) => m.is_final);
}

/** Last season's teams, worst record first (the rookie draft order). */
export async function worstFirstOrder(admin: Admin, guildId: string, season: number): Promise<string[]> {
  const { standings } = await regularStandings(admin, guildId, season);
  return standings.map((s) => s.critic_id).reverse();
}

export interface NextSeasonResult {
  season: number;
  carriedTalent: number;
  futures: number;
}

/** The commissioner starts the next season: same members, new rosters (plus dynasty carryover). */
export async function startNextSeason(guildId: string, userId: string): Promise<NextSeasonResult> {
  const admin = createAdminClient();
  const { data: guild } = await admin
    .from("guilds")
    .select("owner_id, season_year, dynasty, is_simulation, sim_date")
    .eq("id", guildId)
    .single();
  if (!guild) throw new Error("Guild not found.");
  if (guild.owner_id !== userId) throw new Error("Only the commissioner can start the next season.");
  const season = guild.season_year as number;
  if (!(await seasonComplete(admin, guildId, season))) throw new Error(`The ${season} season isn't over yet. It ends when the playoffs are final.`);
  const next = season + 1;

  const [{ data: members }, { data: oldRosters }] = await Promise.all([
    admin.from("guild_critics").select("critic_id").eq("guild_id", guildId),
    admin
      .from("rosters")
      .select("id, critic_id, roster_people(person_id, role), roster_movies(movie_id, future, movies(release_date))")
      .eq("guild_id", guildId)
      .eq("season_year", season),
  ]);

  // New rosters for the new season (joining a guild only makes one for the season at the time).
  const { data: existing } = await admin.from("rosters").select("id, critic_id").eq("guild_id", guildId).eq("season_year", next);
  const have = new Set((existing ?? []).map((r) => r.critic_id));
  const missing = (members ?? []).map((m) => m.critic_id).filter((c) => !have.has(c));
  const { data: made, error: rErr } = missing.length
    ? await admin.from("rosters").insert(missing.map((critic_id) => ({ guild_id: guildId, critic_id, season_year: next }))).select("id, critic_id")
    : { data: [] as Array<{ id: string; critic_id: string }>, error: null };
  if (rErr) throw new Error(`Couldn't set up next season's teams: ${rErr.message}`);
  const newRoster = new Map([...(existing ?? []), ...(made ?? [])].map((r) => [r.critic_id, r.id]));

  let carriedTalent = 0;
  let futures = 0;
  if (guild.dynasty) {
    type Old = {
      critic_id: string;
      roster_people: Array<{ person_id: string; role: "actor" | "director" }>;
      roster_movies: Array<{ movie_id: string; future: boolean | null; movies: { release_date: string | null } | null }>;
    };
    const people: Array<{ roster_id: string; person_id: string; role: "actor" | "director"; acquired_via: string }> = [];
    const movies: Array<{ roster_id: string; movie_id: string; acquired_via: "draft"; is_starter: null }> = [];
    for (const r of (oldRosters ?? []) as unknown as Old[]) {
      const to = newRoster.get(r.critic_id);
      if (!to) continue; // left the guild
      for (const p of r.roster_people ?? []) people.push({ roster_id: to, person_id: p.person_id, role: p.role, acquired_via: "keeper" });
      // A future movie joins the new roster if it really opens in the new season (delays are the owner's risk).
      for (const m of r.roster_movies ?? []) {
        if (m.future && releaseMonth(m.movies?.release_date ?? null, next) !== null) movies.push({ roster_id: to, movie_id: m.movie_id, acquired_via: "draft", is_starter: null });
      }
    }
    if (people.length) {
      const { error } = await admin.from("roster_people").upsert(people, { onConflict: "roster_id,person_id", ignoreDuplicates: true });
      if (error) throw new Error(`Couldn't carry over actors and directors: ${error.message}`);
      carriedTalent = people.length;
    }
    if (movies.length) {
      const { error } = await admin.from("roster_movies").insert(movies);
      if (error) throw new Error(`Couldn't bring in future movies: ${error.message}`);
      futures = movies.length;
    }
  }

  const { error: gErr } = await admin
    .from("guilds")
    .update({ season_year: next, ...(guild.is_simulation ? { sim_date: `${next}-04-01` } : {}) })
    .eq("id", guildId);
  if (gErr) throw new Error(`Couldn't start the ${next} season: ${gErr.message}`);

  const parts = [`The ${next} season is open.`];
  if (guild.dynasty) parts.push(`${carriedTalent} actors and directors carried over${futures ? `, ${futures} future movie${futures === 1 ? "" : "s"} joined their rosters` : ""}. The draft goes worst record first.`);
  else parts.push("Same guild, fresh rosters. Schedule the draft when you're ready.");
  await logActivity(guildId, userId, "note", parts.join(" "));
  return { season: next, carriedTalent, futures };
}

type TalentGuild = { id: string; dynasty?: boolean | null; talent_enabled?: boolean | null; actor_picks?: number | null; director_picks?: number | null };

/**
 * How many actors and directors each team drafts this season. A dynasty guild's first season uses
 * the guild's setting; every season after is a rookie draft: one actor and one director (the rest
 * of the talent carries over), then the movie rounds.
 */
export async function draftTalentPicks(admin: Admin, g: TalentGuild, season: number): Promise<{ actor: number; director: number }> {
  if (g.talent_enabled === false) return { actor: 0, director: 0 };
  const normal = { actor: g.actor_picks ?? 3, director: g.director_picks ?? 3 };
  if (!g.dynasty) return normal;
  const { data: prev } = await admin.from("drafts").select("id").eq("guild_id", g.id).lt("season_year", season).eq("status", "completed").limit(1);
  return (prev ?? []).length ? { actor: 1, director: 1 } : normal;
}

/** Actors and directors already on a team in this guild this season ("actor:<id>" keys): kept players aren't draftable. */
export async function keptTalentKeys(admin: Admin, guildId: string, season: number): Promise<Set<string>> {
  const { data } = await admin.from("rosters").select("roster_people(person_id, role)").eq("guild_id", guildId).eq("season_year", season);
  const keys = new Set<string>();
  for (const r of (data ?? []) as unknown as Array<{ roster_people: Array<{ person_id: string; role: string }> | null }>) {
    for (const p of r.roster_people ?? []) keys.add(`${p.role}:${p.person_id}`);
  }
  return keys;
}
