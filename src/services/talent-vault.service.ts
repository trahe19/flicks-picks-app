/**
 * Actors and directors in the Vault. Same blind bids as movies (one Vault Bucks budget,
 * settled Wednesdays), but only talent with a scoring movie still to open this season is
 * listed: a pickup has to be able to score.
 * SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { guildNow } from "@/services/clock.service";
import { assertMember, getGuildSettings } from "@/services/lineup.service";
import { firstWinnableRelease, priorityOrder, spentBy } from "@/services/vault.service";
import { SCORING_BILLING_MAX, DEFAULT_TALENT, talentShare, type TalentRole } from "@/utils/talent";
import { seasonWindow } from "@/utils/season";

type Admin = ReturnType<typeof createAdminClient>;

export interface VaultTalent {
  person_id: string;
  role: TalentRole;
  name: string;
  profile_url: string | null;
  next: { title: string; release_date: string };
  movies: number;
  myBid: number | null;
  /** Their scoring movies still to open this season. */
  credits: Array<{ movie_id: string; title: string; release_date: string; billing: number }>;
}

export interface TalentVaultView {
  enabled: boolean;
  people: VaultTalent[];
  mine: Array<{ person_id: string; role: TalentRole; name: string; banked: boolean }>;
  myBids: Array<{ id: string; amount: number; name: string; role: TalentRole; drop: string | null }>;
  limits: { actor: number; director: number };
}

async function guildTalent(admin: Admin, guildId: string, season: number) {
  const { data } = await admin
    .from("rosters")
    .select("id, critic_id, roster_people(person_id, role, banked_at, people(name))")
    .eq("guild_id", guildId)
    .eq("season_year", season);
  type R = { id: string; critic_id: string; roster_people: Array<{ person_id: string; role: TalentRole; banked_at: string | null; people: { name: string } | null }> };
  return (data ?? []) as unknown as R[];
}

async function talentSettings(admin: Admin, guildId: string) {
  const { data } = await admin.from("guilds").select("talent_enabled, actor_picks, director_picks").eq("id", guildId).single();
  return {
    enabled: data?.talent_enabled !== false,
    limits: { actor: data?.actor_picks ?? DEFAULT_TALENT.actorPicks, director: data?.director_picks ?? DEFAULT_TALENT.directorPicks },
  };
}

/** Scoring credits (top-billed actor or director, English, this season) opening on or after `from`. */
async function upcomingCredits(admin: Admin, from: string, to: string, opts: { personIds?: string[]; search?: string } = {}) {
  let q = admin
    .from("movie_credits")
    .select("person_id, role, billing, people!inner(name, profile_url, popularity), movies!inner(id, title, release_date, original_language, popularity)")
    .lte("billing", SCORING_BILLING_MAX)
    .gte("movies.release_date", from)
    .lte("movies.release_date", to)
    .eq("movies.original_language", "en")
    .limit(opts.personIds ? 500 : 400);
  if (opts.personIds) q = q.in("person_id", opts.personIds);
  if (opts.search?.trim()) q = q.ilike("people.name", `%${opts.search.trim()}%`);
  const { data } = await q;
  type C = {
    person_id: string;
    role: TalentRole;
    billing: number;
    people: { name: string; profile_url: string | null; popularity: number | null };
    movies: { id: string; title: string; release_date: string; popularity: number | null };
  };
  return ((data ?? []) as unknown as C[]).filter((c) => talentShare(c.role, c.billing) > 0);
}

export async function getTalentVault(guildId: string, criticId: string, search?: string): Promise<TalentVaultView> {
  const admin = createAdminClient();
  const [guild, settings] = await Promise.all([getGuildSettings(admin, guildId), talentSettings(admin, guildId)]);
  if (!settings.enabled) return { enabled: false, people: [], mine: [], myBids: [], limits: settings.limits };
  const season = guild.season_year;
  const { from, to } = seasonWindow(season);
  const winnable = firstWinnableRelease(await guildNow(guildId, admin));
  const start = winnable > from ? winnable : from;
  const [rosters, credits, { data: bids }] = await Promise.all([
    guildTalent(admin, guildId, season),
    upcomingCredits(admin, start, to, { search }),
    admin
      .from("vault_bids")
      .select("id, amount, add_person_id, add_role, drop_person_id")
      .eq("guild_id", guildId)
      .eq("critic_id", criticId)
      .eq("status", "pending")
      .not("add_person_id", "is", null),
  ]);
  const owned = new Set(rosters.flatMap((r) => r.roster_people.map((p) => `${p.role}:${p.person_id}`)));
  const byKey = new Map<string, VaultTalent & { hype: number }>();
  for (const c of credits) {
    const key = `${c.role}:${c.person_id}`;
    if (owned.has(key)) continue;
    const cur = byKey.get(key);
    const hype = Number(c.movies.popularity ?? 0) + Number(c.people.popularity ?? 0) / 10;
    if (!cur) {
      byKey.set(key, {
        person_id: c.person_id,
        role: c.role,
        name: c.people.name,
        profile_url: c.people.profile_url,
        next: { title: c.movies.title, release_date: c.movies.release_date },
        movies: 1,
        myBid: null,
        hype,
        credits: [{ movie_id: c.movies.id, title: c.movies.title, release_date: c.movies.release_date, billing: c.billing }],
      });
    } else {
      cur.movies++;
      cur.hype += hype;
      cur.credits.push({ movie_id: c.movies.id, title: c.movies.title, release_date: c.movies.release_date, billing: c.billing });
      if (c.movies.release_date < cur.next.release_date) cur.next = { title: c.movies.title, release_date: c.movies.release_date };
    }
  }
  for (const b of bids ?? []) {
    const t = byKey.get(`${b.add_role}:${b.add_person_id}`);
    if (t) t.myBid = b.amount;
  }
  const mine = rosters.find((r) => r.critic_id === criticId)?.roster_people ?? [];
  const nameOf = (id: string | null) => (id ? mine.find((m) => m.person_id === id)?.people?.name ?? null : null);
  const bidNames = new Map(credits.map((c) => [c.person_id, c.people.name]));
  return {
    enabled: true,
    people: [...byKey.values()].sort((a, b) => b.hype - a.hype).slice(0, 150).map((t) => ({ person_id: t.person_id, role: t.role, name: t.name, profile_url: t.profile_url, next: t.next, movies: t.movies, myBid: t.myBid, credits: t.credits })),
    mine: mine.map((m) => ({ person_id: m.person_id, role: m.role, name: m.people?.name ?? "Talent", banked: !!m.banked_at })),
    myBids: (bids ?? []).map((b) => ({
      id: b.id,
      amount: b.amount,
      name: bidNames.get(b.add_person_id!) ?? "Talent",
      role: b.add_role as TalentRole,
      drop: nameOf(b.drop_person_id ?? null),
    })),
    limits: settings.limits,
  };
}

/** Place (or replace) a blind bid on an actor or director. */
export async function placeTalentBid(guildId: string, criticId: string, role: TalentRole, personId: string, amount: number, dropPersonId?: string | null) {
  const admin = createAdminClient();
  await assertMember(admin, guildId, criticId);
  const { data: draft } = await admin.from("drafts").select("status").eq("guild_id", guildId).order("created_at", { ascending: false }).limit(1);
  if (draft?.[0]?.status !== "completed") throw new Error("The Vault opens after your guild's draft.");
  const [guild, settings] = await Promise.all([getGuildSettings(admin, guildId), talentSettings(admin, guildId)]);
  if (!settings.enabled) throw new Error("This league doesn't use actors and directors.");
  const bid = Math.floor(Number(amount));
  if (!Number.isFinite(bid) || bid < 0) throw new Error("Bids are whole Vault Bucks, $0 or more.");
  const season = guild.season_year;
  const { from, to } = seasonWindow(season);
  const winnable = firstWinnableRelease(await guildNow(guildId, admin));
  const upcoming = (await upcomingCredits(admin, winnable > from ? winnable : from, to, { personIds: [personId] })).filter((c) => c.role === role);
  if (!upcoming.length) throw new Error("They have no scoring movie left this season, so they couldn't score for you.");

  const rosters = await guildTalent(admin, guildId, season);
  if (rosters.some((r) => r.roster_people.some((p) => p.person_id === personId && p.role === role))) throw new Error("Someone already has them.");
  const mine = rosters.find((r) => r.critic_id === criticId);
  if (!mine) throw new Error("You don't have a roster yet.");
  if (dropPersonId && !mine.roster_people.some((p) => p.person_id === dropPersonId)) throw new Error("The person you're dropping isn't on your team.");
  const active = mine.roster_people.filter((p) => p.role === role && !p.banked_at).length;
  const dropFrees = dropPersonId ? mine.roster_people.some((p) => p.person_id === dropPersonId && p.role === role && !p.banked_at) : false;
  if (active - (dropFrees ? 1 : 0) >= settings.limits[role]) throw new Error(`Your ${role}s are full. Pick one to drop if you win.`);
  const left = guild.vault_budget - (await spentBy(admin, guildId, season, criticId));
  if (bid > left) throw new Error(`You only have $${left} Vault Bucks left.`);

  await admin
    .from("vault_bids")
    .update({ status: "cancelled", processed_at: new Date().toISOString() })
    .eq("guild_id", guildId)
    .eq("critic_id", criticId)
    .eq("add_person_id", personId)
    .eq("status", "pending");
  const { error } = await admin.from("vault_bids").insert({
    guild_id: guildId,
    season_year: season,
    critic_id: criticId,
    add_movie_id: null,
    drop_movie_id: null,
    add_person_id: personId,
    add_role: role,
    drop_person_id: dropPersonId ?? null,
    amount: bid,
  });
  if (error) throw new Error(error.message);
}

/** Drop an actor or director now. */
export async function dropTalent(guildId: string, criticId: string, role: TalentRole, personId: string) {
  const admin = createAdminClient();
  await assertMember(admin, guildId, criticId);
  const guild = await getGuildSettings(admin, guildId);
  const { data: roster } = await admin.from("rosters").select("id").eq("guild_id", guildId).eq("critic_id", criticId).eq("season_year", guild.season_year).maybeSingle();
  if (!roster) throw new Error("You don't have a roster yet.");
  await admin.from("roster_people").delete().eq("roster_id", roster.id).eq("person_id", personId).eq("role", role);
  await admin.from("talent_starts").delete().eq("roster_id", roster.id).eq("person_id", personId).eq("role", role);
}

/** Settles pending talent bids (called with the movie bids on Wednesdays). */
export async function processTalentBids(admin: Admin, guildId: string, season: number, now: Date): Promise<number> {
  const { data } = await admin
    .from("vault_bids")
    .select("*")
    .eq("guild_id", guildId)
    .eq("season_year", season)
    .eq("status", "pending")
    .not("add_person_id", "is", null);
  if (!data?.length) return 0;
  const [guild, settings, order] = await Promise.all([getGuildSettings(admin, guildId), talentSettings(admin, guildId), priorityOrder(admin, guildId, season)]);
  const rank = (id: string) => {
    const i = order.indexOf(id);
    return i < 0 ? order.length : i;
  };
  const pending = [...data].sort((a, b) => b.amount - a.amount || rank(a.critic_id) - rank(b.critic_id) || a.created_at.localeCompare(b.created_at));
  const { to } = seasonWindow(season);
  const today = now.toISOString().slice(0, 10);
  const stamp = now.toISOString();
  let awarded = 0;
  for (const bid of pending) {
    const role = bid.add_role as TalentRole;
    const personId = bid.add_person_id!;
    const rosters = await guildTalent(admin, guildId, season);
    const mine = rosters.find((r) => r.critic_id === bid.critic_id);
    const taken = rosters.some((r) => r.roster_people.some((p) => p.person_id === personId && p.role === role));
    const scorable = (await upcomingCredits(admin, today > `${season}-01-01` ? today : `${season}-01-01`, to, { personIds: [personId] })).some((c) => c.role === role && c.movies.release_date > today);
    const left = guild.vault_budget - (await spentBy(admin, guildId, season, bid.critic_id));
    let ok = settings.enabled && !!mine && !taken && scorable && bid.amount <= left;
    if (ok && mine) {
      const active = mine.roster_people.filter((p) => p.role === role && !p.banked_at).length;
      const dropRow = bid.drop_person_id ? mine.roster_people.find((p) => p.person_id === bid.drop_person_id) : null;
      if (bid.drop_person_id && !dropRow) ok = false;
      if (ok && active - (dropRow && dropRow.role === role && !dropRow.banked_at ? 1 : 0) >= settings.limits[role]) ok = false;
      if (ok) {
        if (dropRow) {
          await admin.from("roster_people").delete().eq("roster_id", mine.id).eq("person_id", dropRow.person_id).eq("role", dropRow.role);
          await admin.from("talent_starts").delete().eq("roster_id", mine.id).eq("person_id", dropRow.person_id);
        }
        const { error } = await admin.from("roster_people").insert({ roster_id: mine.id, person_id: personId, role, acquired_via: "waiver" });
        ok = !error;
      }
    }
    await admin.from("vault_bids").update({ status: ok ? "won" : "lost", processed_at: stamp }).eq("id", bid.id);
    if (ok) awarded++;
  }
  return awarded;
}
