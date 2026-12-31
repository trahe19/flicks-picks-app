/**
 * The search box's assistant. Answers questions and requests about the site from the site's own
 * data: where to go, the best movies of a year or genre, what's coming out, facts about a movie
 * (director, cast, box office, scores, FlicksPoints), and how the game works.
 *
 * Two layers, both free: built-in understanding that needs no service at all, and (when a free
 * GROQ_API_KEY is set) an AI model that can use the same site tools for open-ended questions.
 * If the AI is unavailable or out of free quota, the built-in answer is used.
 * SERVER-ONLY.
 */
import { browseMovies, GENRES } from "@/services/browse.service";
import { searchEverything, type SearchMovieHit, type SearchPersonHit } from "@/services/search.service";
import { getMovieDetail } from "@/services/movie-detail.service";
import { searchHelp } from "@/utils/help-search";
import { toTodaysDollars, adjustsForInflation } from "@/utils/inflation";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMovieRecommendations, tmdbPosterUrl } from "@/lib/tmdb/client";

export interface AssistantAnswer {
  text: string;
  /** Buttons: the first is where Enter goes. */
  links: Array<{ label: string; href: string }>;
  movies: SearchMovieHit[];
  people: SearchPersonHit[];
  /** "go" requests: the page to open right away. */
  navigate?: string;
  via: "built-in" | "ai";
}

// ── Pages people ask for ─────────────────────────────────────────────────
const PAGES: Array<{ re: RegExp; label: string; href: string }> = [
  { re: /\bstudio|make an edit|edit(or|s)?\b/i, label: "Studio", href: "/studio" },
  { re: /\blobby|feed\b/i, label: "Lobby", href: "/lobby" },
  { re: /\bgoat( draft)?\b/i, label: "GOAT Draft", href: "/arcade/goat" },
  { re: /\bquiz|trivia\b/i, label: "Movie Quiz", href: "/arcade/quiz" },
  { re: /\bmonthly( challenge)?\b/i, label: "Monthly Challenge", href: "/arcade/monthly" },
  { re: /\boscar(s)? ballot|ballot\b/i, label: "Awards Ballot", href: "/arcade/ballot" },
  { re: /\barcade|games?\b/i, label: "Arcade", href: "/arcade" },
  { re: /\b(my )?(profile|page)\b/i, label: "Your profile", href: "/u/me" },
  { re: /\bsettings|account|password|username|delete (my )?account\b/i, label: "Settings", href: "/profile" },
  { re: /\bwatchlist\b/i, label: "Watchlist", href: "/u/me?tab=watchlist" },
  { re: /\bwrapped\b/i, label: "My Wrapped", href: "/wrapped" },
  { re: /\b(my )?guilds?|fantasy|league|standings|roster|lineup|draft room\b/i, label: "Fantasy", href: "/dashboard" },
  { re: /\bcreate (a )?guild|start (a )?guild|new guild\b/i, label: "Create a guild", href: "/guilds/new" },
  { re: /\bhow to play|rules|scoring\b/i, label: "How to play", href: "/how-to-play" },
  { re: /\bpremium|subscribe\b/i, label: "Premium", href: "/premium" },
  { re: /\bnews\b/i, label: "News", href: "/news" },
  { re: /\bgreat(s|est)|all[- ]time\b/i, label: "All-Time Greats", href: "/greats" },
  { re: /\bindie\b/i, label: "Indie", href: "/indie" },
  { re: /\bcoming soon|upcoming\b/i, label: "Coming soon", href: "/movies?soon=1" },
  { re: /\bbrowse|all movies|movie list\b/i, label: "Browse movies", href: "/movies" },
  { re: /\bmovies( page| hub)?\b/i, label: "Movies", href: "/top" },
  { re: /\bmock draft\b/i, label: "Mock draft", href: "/mock-draft" },
];
const GO = /^(?:please\s+)?(?:take me to|go to|open|show me|bring me to|navigate to|where(?:'s| is| do i find)?|i want to (?:see|go to)|get me to)\s+(?:the\s+|my\s+)?/i;

const GENRE_ALIASES: Record<string, string> = { comedies: "Comedy", dramas: "Drama", thrillers: "Thriller", westerns: "Western", musicals: "Music", documentaries: "Documentary", mysteries: "Mystery", romances: "Romance", "sci-fi": "Science Fiction", scifi: "Science Fiction", "science fiction": "Science Fiction", animated: "Animation", cartoon: "Animation", scary: "Horror", funny: "Comedy", romantic: "Romance", "rom-com": "Romance", kids: "Family" };
function genreIn(q: string): string | null {
  const low = q.toLowerCase();
  for (const [k, v] of Object.entries(GENRE_ALIASES)) if (low.includes(k)) return v;
  return GENRES.find((g) => new RegExp(`\\b${g.toLowerCase()}\\b`).test(low)) ?? null;
}
const money = (usd: number | null | undefined) => (usd ? (usd >= 1e9 ? `$${(usd / 1e9).toFixed(2)}B` : `$${Math.round(usd / 1e6)}M`) : null);
const toHit = (m: { id: string; title: string; poster_url: string | null; release_date: string | null }): SearchMovieHit => ({ id: m.id, title: m.title, poster_url: m.poster_url, release_date: m.release_date, href: `/movies/${m.id}` });

/** A plain search term (no question words) is left to the normal search results. */
export const looksLikeAsk = (q: string) =>
  /\?|^(who|what|when|where|which|how|why|is|are|does|did|can|should|show|take|go|open|find|best|top|recommend|suggest|give|list|tell|upcoming|new)\b/i.test(q.trim()) || /\b(best|top|worst|highest|lowest|vs\.?|versus|directed|starring|box office|rating|score|points)\b/i.test(q);

// ── Built-in understanding ───────────────────────────────────────────────
async function builtIn(q: string): Promise<AssistantAnswer | null> {
  const query = q.trim();
  const base: AssistantAnswer = { text: "", links: [], movies: [], people: [], via: "built-in" };

  // "take me to the studio"
  if (GO.test(query)) {
    const page = PAGES.find((p) => p.re.test(query.replace(GO, "")));
    if (page) return { ...base, text: `Here's ${page.label}.`, links: [{ label: `Open ${page.label}`, href: page.href }], navigate: page.href };
  }

  // "movies like interstellar", "something similar to heat"
  const like = query.match(/\b(?:like|similar to|in the vein of|if i liked|if i loved)\s+(.+?)\??$/i)?.[1];
  if (like) {
    const found = await searchEverything(like);
    const want = like.toLowerCase().replace(/[^a-z0-9 ]/g, "").trim();
    const hit = found.movies.find((m) => m.title.toLowerCase().replace(/[^a-z0-9 ]/g, "").trim() === want) ?? found.movies[0];
    const tmdbId = hit ? await tmdbIdOf(hit) : null;
    if (hit && tmdbId) {
      const recs = (await getMovieRecommendations(tmdbId).catch(() => [])).filter((r) => r.original_language === "en" && r.poster_path && (r.vote_count ?? 0) >= 50).slice(0, 6);
      if (recs.length) {
        const { data } = await createAdminClient().from("movies").select("id, tmdb_id").in("tmdb_id", recs.map((r) => r.id));
        const ours = new Map((data ?? []).map((m) => [m.tmdb_id as number, m.id as string]));
        return {
          ...base,
          text: `If you liked ${hit.title}, try ${recs.slice(0, 3).map((r) => r.title).join(", ")}.`,
          movies: recs.map((r) => ({ id: ours.get(r.id) ?? `tmdb-${r.id}`, title: r.title, poster_url: tmdbPosterUrl(r.poster_path!, "w342"), release_date: r.release_date ?? null, href: ours.has(r.id) ? `/movies/${ours.get(r.id)}` : `/movies/tmdb/${r.id}` })),
          links: [{ label: `Open ${hit.title}`, href: hit.href }],
        };
      }
    }
  }

  // "best horror movies of 2019", "top movies 2024", "highest scoring comedy"
  const best = /\b(best|top|highest[- ]?scor\w*|greatest|biggest)\b/i.test(query) && /\b(movies?|films?|pictures?)\b|\b(19|20)\d{2}\b/i.test(query);
  const year = Number(query.match(/\b(19[3-9]\d|20[0-4]\d)\b/)?.[1]) || undefined;
  const genre = genreIn(query);
  if (best) {
    const { movies } = await browseMovies({ year, genre: genre ?? undefined, sort: "points", page: 1, released: true });
    const top = movies.filter((m) => m.poster_url).slice(0, 6);
    if (top.length) {
      const what = `${genre ? `${genre.toLowerCase()} ` : ""}movies${year ? ` of ${year}` : ""}`;
      return {
        ...base,
        text: `The top FlicksPoints ${what}: ${top.slice(0, 3).map((m) => m.title).join(", ")}${top.length > 3 ? " and more" : ""}.`,
        movies: top.map(toHit),
        links: [{ label: `See all ${what}`, href: `/movies?${new URLSearchParams({ ...(year ? { year: String(year) } : {}), ...(genre ? { genre } : {}), sort: "points" })}` }],
      };
    }
  }

  // "upcoming horror movies", "what's coming out"
  if (/\b(upcoming|coming (out|soon)|new releases?|in theaters soon|next month)\b/i.test(query) && !/\b(with|starring|by|from|directed)\b/i.test(query)) {
    const { movies } = await browseMovies({ soon: true, genre: genre ?? undefined, sort: "points", page: 1 });
    const top = movies.filter((m) => m.poster_url).slice(0, 6);
    if (top.length)
      return { ...base, text: `Coming soon${genre ? ` in ${genre.toLowerCase()}` : ""}: ${top.slice(0, 3).map((m) => m.title).join(", ")}.`, movies: top.map(toHit), links: [{ label: "All upcoming movies", href: `/movies?soon=1${genre ? `&genre=${encodeURIComponent(genre)}` : ""}` }] };
  }

  // Facts about one movie: "who directed dune", "how much did barbie make", "oppenheimer rotten tomatoes"
  const fact = query.match(/^(?:who (?:directed|made|was in|is in|stars? in|starred in)|who's in|what(?:'s| is| was) the (?:cast|budget|box office|rating|score) (?:of|for)|how much did|how (?:good|well) (?:is|was|did)|what did)\s+(.+?)(?:\s+(?:make|gross|earn|do|get|score|rated?))?\??$/i)?.[1]
    ?? query.match(/^(.+?)\s+(?:director|cast|box office|budget|rating|rotten tomatoes|imdb|metacritic|flickspoints|points|score)\??$/i)?.[1];
  if (fact) {
    const found = await searchEverything(fact);
    const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
    const want = norm(fact);
    const ours = found.movies.filter((m) => !m.outsidePool);
    const hit = ours.find((m) => norm(m.title) === want) ?? ours.find((m) => norm(m.title).startsWith(want) && !/\d/.test(norm(m.title).slice(want.length))) ?? ours[0] ?? found.movies[0];
    if (hit && !hit.outsidePool) {
      const d = await getMovieDetail(hit.id);
      if (d) {
        const m = d.movie;
        const s = m.stats;
        const yr = m.release_date ? Number(m.release_date.slice(0, 4)) : null;
        const adj = adjustsForInflation(yr);
        const bits: string[] = [];
        if (/direct|made/i.test(query) && d.credits.directors.length) bits.push(`${m.title} was directed by ${d.credits.directors.join(" and ")}.`);
        if (/cast|star|in\b|who's/i.test(query) && d.credits.cast.length) bits.push(`It stars ${d.credits.cast.slice(0, 4).map((c) => c.name).join(", ")}.`);
        if (/make|gross|earn|box office|money|budget/i.test(query) && s?.box_office_usd)
          bits.push(`It made ${money(s.box_office_usd)} at the US box office${adj ? ` (about ${money(toTodaysDollars(s.box_office_usd, yr))} in today's dollars)` : ""}${s.budget_usd ? ` on a ${money(s.budget_usd)} budget` : ""}.`);
        if (/rating|score|rotten|imdb|metacritic|good|well/i.test(query) && s)
          bits.push([s.rt_score != null && `${s.rt_score}% on Rotten Tomatoes`, s.meta_score != null && `${s.meta_score} on Metacritic`, s.imdb_rating != null && `${s.imdb_rating} on IMDb`].filter(Boolean).join(", ") + ".");
        if (m.fantasy_points != null) bits.push(`It's worth ${Number(m.fantasy_points).toFixed(1)} FlicksPoints.`);
        if (!bits.length) bits.push(`${m.title}${yr ? ` (${yr})` : ""}${d.credits.directors[0] ? `, directed by ${d.credits.directors[0]}` : ""}.`);
        return { ...base, text: bits.join(" ").replace(/^\.\s*/, ""), movies: [hit], links: [{ label: `Open ${m.title}`, href: hit.href }] };
      }
    }
  }

  // Rules and how-to questions
  const help = searchHelp(query, 1)[0];
  if (help && /\b(how|what|why|when|can|do|does|is|rules?|scor\w*|points?|draft|waiver|trade|playoff|lineup|bench|start(er)?s?|guild)\b/i.test(query)) {
    return { ...base, text: help.answer, links: [{ label: help.question, href: help.href }] };
  }

  // "movies with zendaya", "directed by nolan": show the person
  if (/\b(with|starring|featuring|directed by|by)\s+\w+/i.test(query)) {
    const found = await searchEverything(query);
    if (found.people.length) {
      const p = found.people[0];
      return { ...base, text: `Here's ${p.name}${p.credits.length ? `, from ${p.credits.slice(0, 3).map((c) => c.title).join(", ")}` : ""}.`, people: found.people.slice(0, 2), movies: found.movies.slice(0, 6), links: [{ label: `Open ${p.name}`, href: p.href }] };
    }
  }
  // A short plain page name ("studio", "my watchlist", "arcade")
  if (query.split(/\s+/).length <= 3 && !genreIn(query)) {
    const page = PAGES.find((p) => p.re.test(query));
    if (page) return { ...base, text: `Here's ${page.label}.`, links: [{ label: `Open ${page.label}`, href: page.href }] };
  }
  return null;
}

/** TMDB id for a search hit (ours from the catalog, or from a /film/<id> link). */
async function tmdbIdOf(hit: SearchMovieHit): Promise<number | null> {
  const m = hit.href.match(/\/(?:film|movies\/tmdb)\/(\d+)/);
  if (m) return Number(m[1]);
  const { data } = await createAdminClient().from("movies").select("tmdb_id").eq("id", hit.id).maybeSingle();
  return (data?.tmdb_id as number | null) ?? null;
}

// ── Free AI layer (Groq), using the same site tools ───────────────────────
type Msg = { role: "system" | "user" | "assistant" | "tool"; content: string | null; tool_calls?: Array<{ id: string; type: "function"; function: { name: string; arguments: string } }>; tool_call_id?: string };

const TOOLS = [
  { type: "function", function: { name: "search", description: "Search the site's movies, actors, directors and studios by name or phrase.", parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } } },
  { type: "function", function: { name: "top_movies", description: "Highest FlicksPoints movies, optionally for a year and/or genre.", parameters: { type: "object", properties: { year: { type: "integer" }, genre: { type: "string", enum: GENRES } } } } },
  { type: "function", function: { name: "upcoming_movies", description: "Movies coming soon to theaters, optionally in a genre.", parameters: { type: "object", properties: { genre: { type: "string", enum: GENRES } } } } },
  { type: "function", function: { name: "movie_facts", description: "Director, cast, box office, budget, critic and audience scores, and FlicksPoints for one movie.", parameters: { type: "object", properties: { title: { type: "string" } }, required: ["title"] } } },
  { type: "function", function: { name: "rules", description: "Look up how the fantasy movie league, guilds, scoring, drafts, Arcade games and site features work.", parameters: { type: "object", properties: { question: { type: "string" } }, required: ["question"] } } },
] as const;

async function aiAnswer(q: string): Promise<AssistantAnswer | null> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;
  const out: AssistantAnswer = { text: "", links: [], movies: [], people: [], via: "ai" };
  const addMovies = (ms: SearchMovieHit[]) => ms.forEach((m) => !out.movies.some((x) => x.id === m.id) && out.movies.length < 8 && out.movies.push(m));

  const run = async (name: string, args: Record<string, unknown>): Promise<unknown> => {
    if (name === "search") {
      const r = await searchEverything(String(args.query ?? ""));
      addMovies(r.movies.slice(0, 4));
      r.people.slice(0, 2).forEach((p) => !out.people.some((x) => x.id === p.id) && out.people.push(p));
      return { movies: r.movies.slice(0, 6).map((m) => ({ title: m.title, date: m.release_date })), people: r.people.slice(0, 3).map((p) => ({ name: p.name, known_for: p.credits.slice(0, 4).map((c) => c.title) })) };
    }
    if (name === "top_movies" || name === "upcoming_movies") {
      const { movies } = await browseMovies({ year: Number(args.year) || undefined, genre: typeof args.genre === "string" ? args.genre : undefined, sort: "points", page: 1, released: name === "top_movies", soon: name === "upcoming_movies" });
      const top = movies.slice(0, 8);
      addMovies(top.filter((m) => m.poster_url).slice(0, 6).map(toHit));
      return top.map((m) => ({ title: m.title, date: m.release_date }));
    }
    if (name === "movie_facts") {
      const r = await searchEverything(String(args.title ?? ""));
      const hit = r.movies.find((m) => !m.outsidePool);
      if (!hit) return { error: "Not found on FlicksPicks." };
      const d = await getMovieDetail(hit.id);
      if (!d) return { error: "Not found." };
      addMovies([hit]);
      const s = d.movie.stats;
      const yr = d.movie.release_date ? Number(d.movie.release_date.slice(0, 4)) : null;
      return {
        title: d.movie.title, release_date: d.movie.release_date, directors: d.credits.directors, cast: d.credits.cast.slice(0, 6).map((c) => c.name), studios: d.studios.slice(0, 2),
        box_office: money(s?.box_office_usd), box_office_today: adjustsForInflation(yr) ? money(toTodaysDollars(s?.box_office_usd, yr)) : undefined, budget: money(s?.budget_usd),
        rotten_tomatoes: s?.rt_score, metacritic: s?.meta_score, imdb: s?.imdb_rating, flickspoints: d.movie.fantasy_points,
      };
    }
    if (name === "rules") {
      const h = searchHelp(String(args.question ?? ""), 3);
      h.slice(0, 1).forEach((x) => out.links.push({ label: x.question, href: x.href }));
      return h.map((x) => ({ question: x.question, answer: x.answer }));
    }
    return { error: "Unknown tool." };
  };

  const messages: Msg[] = [
    {
      role: "system",
      content:
        "You are the FlicksPicks assistant, inside the site's search box. FlicksPicks is a fantasy movie league: people form guilds, draft upcoming US theatrical movies and score FlicksPoints from box office, profit and reviews. Always call tools for facts; never guess numbers. Answer in 1-3 short, friendly sentences, no lists or markdown. Say 'guild', not 'league'. If something isn't on FlicksPicks, say so. Pages you can mention: " +
        PAGES.map((p) => `${p.label} (${p.href})`).join(", "),
    },
    { role: "user", content: q.slice(0, 300) },
  ];
  const model = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
  for (let round = 0; round < 4; round++) {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages, tools: TOOLS, tool_choice: "auto", temperature: 0.2, max_tokens: 400 }),
      signal: AbortSignal.timeout(12000),
    }).catch(() => null);
    if (!res?.ok) return null; // out of free quota, or down: fall back to the built-in answer
    const msg = ((await res.json()) as { choices?: Array<{ message: Msg }> }).choices?.[0]?.message;
    if (!msg) return null;
    if (msg.tool_calls?.length) {
      messages.push({ role: "assistant", content: msg.content ?? null, tool_calls: msg.tool_calls });
      for (const call of msg.tool_calls.slice(0, 4)) {
        let args: Record<string, unknown> = {};
        try {
          args = JSON.parse(call.function.arguments || "{}");
        } catch {
          /* bad args */
        }
        const result = await run(call.function.name, args).catch(() => ({ error: "Lookup failed." }));
        messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result).slice(0, 4000) });
      }
      continue;
    }
    out.text = (msg.content ?? "").replace(/\*\*/g, "").trim().slice(0, 700);
    // Link any page it mentioned.
    for (const p of PAGES) {
      const mentioned = out.text.includes(p.href) || new RegExp(`\\b${p.label}\\b`).test(out.text);
      if (mentioned && out.links.length < 3 && !out.links.some((l) => l.href === p.href)) out.links.push({ label: `Open ${p.label}`, href: p.href });
    }
    out.text = out.text.replace(/\s*\((\/[\w/?=&-]*)\)/g, "");
    return out.text ? out : null;
  }
  return null;
}

/** Answer a question or request typed into the search box (null: just show search results). */
export async function assist(q: string): Promise<AssistantAnswer | null> {
  const query = q.trim().slice(0, 300);
  if (query.length < 3) return null;
  const local = await builtIn(query).catch(() => null);
  // Built-in navigation and direct facts are instant and exact; open-ended asks go to the AI when available.
  if (local && (local.navigate || local.movies.length || local.people.length)) return local;
  if (looksLikeAsk(query)) {
    const ai = await aiAnswer(query).catch(() => null);
    if (ai) return ai;
  }
  return local;
}
