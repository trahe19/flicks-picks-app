/**
 * Box Office Call (Arcade): predict opening weekends. Rules in utils/predictions.ts.
 * SERVER-ONLY.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { POOL_LANGUAGE_FILTER, POOL_MIN_POPULARITY } from "@/services/movie.service";
import { accuracy, badgesFor, isLocked, statsFor, type Badge, type PredictorStats } from "@/utils/predictions";

type Admin = ReturnType<typeof createAdminClient>;

/** How far ahead upcoming openings are listed. */
export const PREDICT_WINDOW_DAYS = 28;

export interface UpcomingOpening {
  id: string;
  title: string;
  poster_url: string | null;
  release_date: string;
  myCall: number | null;
  calls: number;
}

export interface PastCall {
  movie_id: string;
  title: string;
  poster_url: string | null;
  release_date: string;
  predicted: number;
  actual: number | null;
  accuracy: number | null;
}

export interface LeaderRow {
  user_id: string;
  name: string;
  rating: number;
  average: number;
  scored: number;
  rank: number;
  isMe: boolean;
}

const day = (d: Date) => d.toISOString().slice(0, 10);

export async function getUpcomingOpenings(userId: string | null, now: Date = new Date()): Promise<UpcomingOpening[]> {
  const admin = createAdminClient();
  const end = new Date(now.getTime() + PREDICT_WINDOW_DAYS * 86_400_000);
  const { data: movies } = await admin
    .from("movies")
    .select("id, title, poster_url, release_date, popularity")
    .gte("release_date", day(now))
    .lte("release_date", day(end))
    .gte("popularity", POOL_MIN_POPULARITY * 2)
    .or(POOL_LANGUAGE_FILTER)
    .order("release_date")
    .limit(40);
  const list = (movies ?? []).filter((m) => m.release_date && !isLocked(m.release_date, now));
  if (!list.length) return [];
  const { data: calls } = await admin.from("box_office_predictions").select("movie_id, user_id, predicted_usd").in("movie_id", list.map((m) => m.id));
  return list.map((m) => ({
    id: m.id,
    title: m.title,
    poster_url: m.poster_url,
    release_date: m.release_date!,
    myCall: (calls ?? []).find((c) => c.movie_id === m.id && c.user_id === userId)?.predicted_usd ?? null,
    calls: (calls ?? []).filter((c) => c.movie_id === m.id).length,
  }));
}

export async function savePrediction(userId: string, movieId: string, predictedUsd: number): Promise<void> {
  const admin = createAdminClient();
  const usd = Math.round(predictedUsd);
  if (!Number.isFinite(usd) || usd < 100_000 || usd > 1_000_000_000) throw new Error("Enter an opening between $0.1M and $1,000M.");
  const { data: movie } = await admin.from("movies").select("release_date").eq("id", movieId).single();
  if (!movie?.release_date) throw new Error("That movie doesn't have a release date yet.");
  if (isLocked(movie.release_date)) throw new Error("Calls for this movie are locked: it's already opening.");
  const { error } = await admin
    .from("box_office_predictions")
    .upsert({ user_id: userId, movie_id: movieId, predicted_usd: usd, updated_at: new Date().toISOString() }, { onConflict: "user_id,movie_id" });
  if (error) throw new Error(error.message);
}

async function allScored(admin: Admin) {
  const { data: actuals } = await admin.from("opening_weekends").select("movie_id, actual_usd");
  const actual = new Map((actuals ?? []).map((a) => [a.movie_id, Number(a.actual_usd)]));
  if (!actual.size) return { actual, calls: [] as Array<{ user_id: string; movie_id: string; predicted_usd: number }> };
  const { data: calls } = await admin.from("box_office_predictions").select("user_id, movie_id, predicted_usd").in("movie_id", [...actual.keys()]);
  return { actual, calls: calls ?? [] };
}

/** Everyone with scored calls, ranked by rating. */
export async function getLeaderboard(userId: string | null, limit = 25): Promise<{ rows: LeaderRow[]; players: number; me: LeaderRow | null }> {
  const admin = createAdminClient();
  const { actual, calls } = await allScored(admin);
  const byUser = new Map<string, number[]>();
  for (const c of calls) byUser.set(c.user_id, [...(byUser.get(c.user_id) ?? []), accuracy(Number(c.predicted_usd), actual.get(c.movie_id)!)]);
  const ranked = [...byUser.entries()]
    .map(([id, accs]) => ({ id, s: statsFor(accs, 0) }))
    .sort((a, b) => b.s.rating - a.s.rating || b.s.scored - a.s.scored);
  const ids = ranked.map((r) => r.id);
  const { data: profiles } = ids.length ? await admin.from("profiles").select("id, display_name").in("id", ids) : { data: [] };
  const rows = ranked.map((r, i) => ({
    user_id: r.id,
    name: profiles?.find((p) => p.id === r.id)?.display_name ?? "Critic",
    rating: r.s.rating,
    average: r.s.average ?? 0,
    scored: r.s.scored,
    rank: i + 1,
    isMe: r.id === userId,
  }));
  return { rows: rows.slice(0, limit), players: rows.length, me: rows.find((r) => r.isMe) ?? null };
}

/** One person's record: past calls, stats and badges (for the Arcade page and profiles). */
export async function getPredictor(userId: string): Promise<{ stats: PredictorStats; badges: Badge[]; past: PastCall[]; rank: number | null; players: number }> {
  const admin = createAdminClient();
  const [{ data: mine }, board] = await Promise.all([
    admin
      .from("box_office_predictions")
      .select("movie_id, predicted_usd, movies(title, poster_url, release_date)")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    getLeaderboard(userId, 0),
  ]);
  type R = {
    movie_id: string;
    predicted_usd: number;
    movies: { title: string; poster_url: string | null; release_date: string | null } | null;
  };
  const rows = (mine ?? []) as unknown as R[];
  const { data: openings } = rows.length
    ? await admin.from("opening_weekends").select("movie_id, actual_usd").in("movie_id", rows.map((r) => r.movie_id))
    : { data: [] as Array<{ movie_id: string; actual_usd: number }> };
  const past: PastCall[] = rows.map((r) => {
    const o = openings?.find((x) => x.movie_id === r.movie_id);
    const act = o ? Number(o.actual_usd) : null;
    return {
      movie_id: r.movie_id,
      title: r.movies?.title ?? "Movie",
      poster_url: r.movies?.poster_url ?? null,
      release_date: r.movies?.release_date ?? "",
      predicted: Number(r.predicted_usd),
      actual: act,
      accuracy: act ? accuracy(Number(r.predicted_usd), act) : null,
    };
  });
  const accs = past.filter((p) => p.accuracy !== null).map((p) => p.accuracy!);
  const stats = statsFor(accs, past.length - accs.length);
  const rank = board.me?.rank ?? null;
  return { stats, badges: badgesFor(stats, rank, board.players, accs.filter((a) => a >= 98).length), past, rank, players: board.players };
}

/** Admin: recent openings that need a real number entered. */
export async function getOpeningsToEnter(now: Date = new Date()) {
  const admin = createAdminClient();
  const from = day(new Date(now.getTime() - 45 * 86_400_000));
  const { data: calls } = await admin.from("box_office_predictions").select("movie_id");
  const ids = [...new Set((calls ?? []).map((c) => c.movie_id))];
  if (!ids.length) return [];
  const [{ data: movies }, { data: actuals }] = await Promise.all([
    admin.from("movies").select("id, title, release_date").in("id", ids).gte("release_date", from).lte("release_date", day(now)).order("release_date", { ascending: false }),
    admin.from("opening_weekends").select("movie_id, actual_usd").in("movie_id", ids),
  ]);
  return (movies ?? []).map((m) => ({
    ...m,
    calls: (calls ?? []).filter((c) => c.movie_id === m.id).length,
    actual: (actuals ?? []).find((a) => a.movie_id === m.id)?.actual_usd ?? null,
  }));
}

export async function setOpeningWeekend(movieId: string, actualUsd: number): Promise<void> {
  const usd = Math.round(actualUsd);
  if (!(usd > 0)) throw new Error("Enter the opening weekend in dollars.");
  const { error } = await createAdminClient().from("opening_weekends").upsert({ movie_id: movieId, actual_usd: usd, entered_at: new Date().toISOString() }, { onConflict: "movie_id" });
  if (error) throw new Error(error.message);
}

/**
 * Fills in opening weekends for movies people made calls on, once their opening weekend is over:
 * finds the movie's Wikipedia article through its TMDB id (via Wikidata) and reads the reported
 * opening. Never overwrites a number an admin entered. Run by the daily and evening jobs.
 */
const plain = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/**
 * The movie's English Wikipedia article: through its Wikidata item (matched by TMDB id) when it has
 * one, else a Wikipedia search for "<title> <year> film", taking only an article named for the movie.
 */
async function wikiPageFor(title: string, tmdbId: number, year: string, headers: Record<string, string>): Promise<string | null> {
  const q = await (await fetch(`https://www.wikidata.org/w/api.php?action=query&list=search&srsearch=haswbstatement:P4947=${tmdbId}&format=json`, { headers, cache: "no-store" })).json();
  const qid: string | undefined = q?.query?.search?.[0]?.title;
  if (qid) {
    const e = await (await fetch(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qid}&props=sitelinks&sitefilter=enwiki&format=json`, { headers, cache: "no-store" })).json();
    const page: string | undefined = e?.entities?.[qid]?.sitelinks?.enwiki?.title;
    if (page) return page;
  }
  const s = await (
    await fetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(`${title} ${year} film`)}&srlimit=5&format=json`, { headers, cache: "no-store" })
  ).json();
  const want = plain(title);
  const hits: Array<{ title: string; snippet: string }> = s?.query?.search ?? [];
  // "Werwulf", "Werwulf (film)" or "Werwulf (2026 film)", and the article mentions the year.
  const hit = hits.find((h) => {
    const name = plain(h.title.replace(/\s*\((\d{4} )?(american )?film\)$/i, ""));
    return name === want && (h.snippet.includes(year) || /\(.*film\)$/i.test(h.title));
  });
  return hit?.title ?? null;
}

export async function syncOpeningWeekends(now: Date = new Date()): Promise<{ filled: number; waiting: string[] }> {
  const { parseOpeningWeekend } = await import("@/utils/opening-wiki");
  const admin = createAdminClient();
  const out = { filled: 0, waiting: [] as string[] };
  const { data: calls } = await admin.from("box_office_predictions").select("movie_id");
  const ids = [...new Set((calls ?? []).map((c) => c.movie_id))];
  if (!ids.length) return out;
  // Opening weekend over: released at least 3 days ago (a Friday release → Monday), within ~2 months.
  const until = day(new Date(now.getTime() - 3 * 86_400_000));
  const from = day(new Date(now.getTime() - 60 * 86_400_000));
  const [{ data: movies }, { data: have }] = await Promise.all([
    admin.from("movies").select("id, title, tmdb_id, release_date").in("id", ids).gte("release_date", from).lte("release_date", until),
    admin.from("opening_weekends").select("movie_id").in("movie_id", ids),
  ]);
  const done = new Set((have ?? []).map((h) => h.movie_id));
  const UA = { "User-Agent": "FlicksPicks/1.0 (fantasy movie league; flicks-picks-app.vercel.app)" };
  for (const m of (movies ?? []).filter((x) => !done.has(x.id) && x.tmdb_id)) {
    try {
      const page = await wikiPageFor(m.title, m.tmdb_id!, (m.release_date ?? "").slice(0, 4), UA);
      if (!page) {
        out.waiting.push(m.title);
        continue;
      }
      const p = await (
        await fetch(`https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(page)}&prop=wikitext&format=json&formatversion=2&redirects=1`, { headers: UA, cache: "no-store" })
      ).json();
      const usd = parseOpeningWeekend(p?.parse?.wikitext ?? "");
      if (!usd) {
        out.waiting.push(m.title);
        continue;
      }
      // Insert only: an admin's number (entered or corrected) always stands.
      const { error } = await admin.from("opening_weekends").insert({ movie_id: m.id, actual_usd: usd, entered_at: new Date().toISOString() });
      if (!error) out.filled++;
    } catch {
      out.waiting.push(m.title);
    }
  }
  return out;
}
