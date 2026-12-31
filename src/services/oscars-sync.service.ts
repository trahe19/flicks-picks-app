/**
 * Keeps a season's Oscar nominees and winners up to date from Wikipedia: the nominees the morning
 * they're announced, then each winner within a minute or two of being read out on the night. Feeds
 * the Arcade's Awards Ballot (live scoring) and the guild playoffs' Oscars round. SERVER-ONLY.
 */
import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { searchMovies, searchPeople } from "@/lib/tmdb/client";
import { ensureMovieFromTmdb } from "@/services/movie-import.service";
import { awardsDates } from "@/services/playoff.service";
import { findCategory } from "@/utils/playoffs";
import { oscarPageTitle, parseOscarWikitext } from "@/utils/oscar-wiki";

type Admin = ReturnType<typeof createAdminClient>;
const PROFILE_BASE = "https://image.tmdb.org/t/p/w185";

/** Why the last fetch came back empty (shown by the admin route). */
let lastFetchNote = "";

async function fetchWikitext(season: number): Promise<string | null> {
  const page = oscarPageTitle(season);
  const headers = { "User-Agent": "FlicksPicks/1.0 (https://flicks-picks-app.vercel.app; trahe2000@gmail.com)", "Api-User-Agent": "FlicksPicks/1.0 (https://flicks-picks-app.vercel.app)" };
  const notes: string[] = [];
  // The API first, then the plain page source as a fallback.
  try {
    const res = await fetch(`https://en.wikipedia.org/w/api.php?action=parse&page=${page}&prop=wikitext&format=json&formatversion=2&redirects=1`, { headers, cache: "no-store" });
    if (res.ok) {
      const j = (await res.json()) as { parse?: { wikitext?: string }; error?: { info?: string } };
      if (j.parse?.wikitext) return j.parse.wikitext;
      notes.push(`api: ${j.error?.info ?? "no wikitext"}`);
    } else notes.push(`api: HTTP ${res.status}`);
  } catch (e) {
    notes.push(`api: ${(e as Error).message}`);
  }
  try {
    const res = await fetch(`https://en.wikipedia.org/w/index.php?title=${page}&action=raw`, { headers, cache: "no-store" });
    if (res.ok) return await res.text();
    notes.push(`raw: HTTP ${res.status}`);
  } catch (e) {
    notes.push(`raw: ${(e as Error).message}`);
  }
  lastFetchNote = notes.join("; ");
  return null;
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Our movie for a nominated film: by title around the season, else found on TMDB and added. */
async function movieFor(admin: Admin, title: string, season: number, cache: Map<string, string | null>, dryRun = false): Promise<string | null> {
  const key = norm(title);
  if (cache.has(key)) return cache.get(key)!;
  let id: string | null = null;
  const { data } = await admin
    .from("movies")
    .select("id, title")
    .ilike("title", title)
    .gte("release_date", `${season - 1}-01-01`)
    .lte("release_date", `${season + 1}-06-30`)
    .order("popularity", { ascending: false })
    .limit(1);
  if (data?.[0]) id = data[0].id;
  if (!id) {
    const hits = [...(await searchMovies(title, season).catch(() => [])), ...(await searchMovies(title, season - 1).catch(() => []))];
    const hit = hits.find((h) => norm(h.title) === key) ?? hits[0];
    if (hit) id = dryRun ? `tmdb:${hit.id}` : await ensureMovieFromTmdb(hit.id).catch(() => null);
  }
  cache.set(key, id);
  return id;
}

/** Our person for a nominee: by name, else found on TMDB and added. */
async function personFor(admin: Admin, name: string, cache: Map<string, string | null>, dryRun = false): Promise<string | null> {
  const key = norm(name);
  if (cache.has(key)) return cache.get(key)!;
  let id: string | null = null;
  const { data } = await admin.from("people").select("id").ilike("name", name).order("popularity", { ascending: false }).limit(1);
  if (data?.[0]) id = data[0].id;
  if (!id) {
    const hits = await searchPeople(name).catch(() => []);
    const hit = hits.find((h) => norm(h.name) === key) ?? hits[0];
    if (hit && dryRun) id = `tmdb:${hit.id}`;
    else if (hit) {
      const { data: row } = await admin
        .from("people")
        .upsert(
          { tmdb_id: hit.id, name: hit.name, profile_url: hit.profile_path ? `${PROFILE_BASE}${hit.profile_path}` : null, popularity: Math.round((hit.popularity ?? 0) * 100) / 100, updated_at: new Date().toISOString() },
          { onConflict: "tmdb_id" },
        )
        .select("id")
        .single();
      id = row?.id ?? null;
    }
  }
  cache.set(key, id);
  return id;
}

export interface OscarSyncResult {
  categories: number;
  nominees: number;
  added: number;
  winners: number;
  unmatched: string[];
  /** Dry run: what would be added or changed. */
  changes?: string[];
  /** Why nothing was found, when nothing was. */
  note?: string;
}

/** Brings a season's Oscar nominees and winners in line with Wikipedia. */
export async function syncOscars(season: number, opts: { dryRun?: boolean } = {}): Promise<OscarSyncResult> {
  const dry = !!opts.dryRun;
  const result: OscarSyncResult = { categories: 0, nominees: 0, added: 0, winners: 0, unmatched: [], changes: dry ? [] : undefined };
  const text = await fetchWikitext(season);
  if (!text) return { ...result, note: `Couldn't read Wikipedia (${lastFetchNote})` };
  const parsed = parseOscarWikitext(text);
  if (!parsed.size) return { ...result, note: `Read ${text.length} characters from Wikipedia but found no categories` };
  const admin = createAdminClient();
  const { data: existing } = await admin.from("award_results").select("id, category, movie_id, person_id, won").eq("season_year", season).eq("show", "oscars");
  const rows = new Map((existing ?? []).map((r) => [`${r.category}|${r.movie_id}|${r.person_id ?? ""}`, r]));
  const movies = new Map<string, string | null>();
  const people = new Map<string, string | null>();
  for (const [category, nominees] of parsed) {
    const cat = findCategory("oscars", category);
    if (!cat) continue;
    result.categories++;
    for (const n of nominees) {
      const movieId = await movieFor(admin, n.film, season, movies, dry);
      const personId = n.person ? await personFor(admin, n.person, people, dry) : null;
      if (!movieId || (n.person && !personId)) {
        result.unmatched.push(`${category}: ${n.person ? `${n.person}, ` : ""}${n.film}`);
        continue;
      }
      result.nominees++;
      if (n.won) result.winners++;
      const key = `${category}|${movieId}|${personId ?? ""}`;
      const row = rows.get(key);
      if (!row) {
        result.added++;
        if (dry) result.changes!.push(`add ${category}: ${n.person ? `${n.person}, ` : ""}${n.film}${n.won ? " (won)" : ""}`);
        else await admin.from("award_results").insert({ season_year: season, show: "oscars", category, tier: cat.tier, movie_id: movieId, person_id: personId, won: n.won });
      } else if (row.won !== n.won) {
        if (dry) result.changes!.push(`${n.won ? "mark won" : "unmark"} ${category}: ${n.person ? `${n.person}, ` : ""}${n.film}`);
        else await admin.from("award_results").update({ won: n.won }).eq("id", row.id);
      }
    }
  }
  return result;
}

/** awards night, Eastern: from the red carpet (6 PM) until well after the show (about 2 AM). */
export function oscarNightLive(season: number, now = new Date()): boolean {
  const start = new Date(`${awardsDates(season).oscars}T23:00:00Z`).getTime();
  return now.getTime() >= start && now.getTime() <= start + 8 * 3600_000;
}

/** The morning nominations come out (8:30 AM Eastern) onward. */
export function nominationsOut(season: number, now = new Date()): boolean {
  return now.getTime() >= new Date(`${awardsDates(season).nominations}T13:00:00Z`).getTime();
}

/**
 * Called when someone opens the ballot: keeps nominees and winners fresh without waiting for the
 * daily job. On awards night it re-reads Wikipedia at most once a minute (shared by everyone);
 * otherwise every 10 minutes until the nominees are on file, then not at all.
 */
export async function freshenOscars(season: number, haveNominees: boolean): Promise<void> {
  const now = new Date();
  if (!nominationsOut(season, now)) return;
  const live = oscarNightLive(season, now);
  if (haveNominees && !live) return;
  const bucket = live ? Math.floor(now.getTime() / 60_000) : Math.floor(now.getTime() / 600_000);
  await unstable_cache(() => syncOscars(season), ["oscar-sync", String(season), live ? "live" : "noms", String(bucket)], {
    revalidate: live ? 60 : 600,
  })().catch(() => null);
}
