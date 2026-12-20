import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { USE_MOCK_SUPPORTING_DATA } from "@/lib/flags";
import { currentSeasonYear, seasonWindow } from "@/utils/season";
import { profitPoints } from "@/utils/scoring-rules";
import { INDIE_LEGENDS } from "@/content/indie-legends";
import { searchMovies as tmdbSearch, tmdbPosterUrl, searchCompanyId, discoverUpcomingByCompanies } from "@/lib/tmdb/client";

/**
 * Indie Spotlight: small movies and the people making them. "Indie" here means
 * a known budget under $40M, or a known independent studio (A24, Neon, Searchlight…),
 * and never a franchise title or a major studio. In FlicksPicks these are
 * the sleepers: profit is scored as multiples of budget, so a cheap hit can
 * outscore a blockbuster.
 */

export const INDIE_BUDGET_MAX = 40_000_000;

const BIG_STUDIOS = [
  "universal", "paramount", "warner", "disney", "marvel", "pixar", "lucasfilm", "sony", "columbia", "20th century",
  "dreamworks", "dc studios", "dc films", "new line", "legendary", "illumination", "skydance", "walt disney", "amazon mgm",
  "metro-goldwyn", "mgm", "netflix", "apple", "tristar", "screen gems", "lionsgate", "sony pictures animation",
];

const isBigStudio = (s: string | null) => !!s && BIG_STUDIOS.some((b) => s.toLowerCase().includes(b));

/** Known independent distributors/producers. Without a budget, only these count as indie. */
const INDIE_STUDIOS = [
  "a24", "neon", "searchlight", "focus features", "blumhouse", "mubi", "bleecker street", "ifc", "sony pictures classics",
  "magnolia", "angel studios", "roadside attractions", "utopia", "oscilloscope", "janus", "kino lorber", "topic studios",
  "annapurna", "plan b", "black bear", "1091", "vertical", "shudder", "fathom", "greenwich", "music box", "strand releasing",
  "decal", "republic pictures", "row k", "elevation", "brainstorm media", "aura entertainment", "independent film company",
];
const isIndieStudio = (s: string | null) => !!s && INDIE_STUDIOS.some((b) => s.toLowerCase().includes(b));

/** Distributors we pull upcoming slates from on TMDB. */
const INDIE_DISTRIBUTORS = ["A24", "Neon", "Searchlight Pictures", "Focus Features", "Blumhouse Productions", "Bleecker Street", "Angel Studios", "IFC Films", "Mubi", "Sony Pictures Classics"];

/** Franchise titles never count as "small", whatever their metadata says. */
const FRANCHISE = /dune|jumanji|avengers|marvel|spider-?man|batman|superman|star wars|jurassic|avatar|fast & furious|mission: impossible|toy story|frozen|shrek|minions|despicable|transformers|harry potter|lord of the rings|hobbit|mario|zelda|sonic/i;

export interface IndieMovie {
  id: string;
  /** Our movie page; null for legends we don't track. */
  href: string | null;
  title: string;
  posterUrl: string | null;
  releaseDate: string | null;
  studio: string | null;
  budgetUsd: number | null;
  grossUsd: number | null;
  /** gross ÷ budget, when both are known */
  multiple: number | null;
  /** FlicksPicks profit points for that multiple */
  profitPts: number | null;
}

export interface IndieDirector {
  personId: string;
  name: string;
  photoUrl: string | null;
  movieTitle: string;
}

export interface IndieSpotlight {
  upcoming: IndieMovie[];
  breakouts: IndieMovie[];
  directors: IndieDirector[];
}

type Row = {
  id: string;
  title: string;
  poster_url: string | null;
  release_date: string | null;
  studio: string | null;
  original_language: string | null;
  popularity: number | null;
  movie_stats: { budget_usd: number | null; box_office_usd: number | null } | { budget_usd: number | null; box_office_usd: number | null }[] | null;
};

function toIndie(r: Row): IndieMovie {
  const st = Array.isArray(r.movie_stats) ? r.movie_stats[0] : r.movie_stats;
  const budget = st?.budget_usd ? Number(st.budget_usd) : null;
  const gross = st?.box_office_usd ? Number(st.box_office_usd) : null;
  const multiple = budget && gross ? Math.round((gross / budget) * 10) / 10 : null;
  return {
    id: r.id,
    href: `/movies/${r.id}`,
    title: r.title,
    posterUrl: r.poster_url,
    releaseDate: r.release_date,
    studio: r.studio || null,
    budgetUsd: budget,
    grossUsd: gross,
    multiple,
    profitPts: budget && gross ? Math.round(profitPoints(gross, budget)) : null,
  };
}

function isIndie(r: Row): boolean {
  if (FRANCHISE.test(r.title) || isBigStudio(r.studio)) return false;
  const st = Array.isArray(r.movie_stats) ? r.movie_stats[0] : r.movie_stats;
  const budget = st?.budget_usd ? Number(st.budget_usd) : null;
  // Strict: a known small budget, or a known indie studio. Unknown budget + unknown studio is not enough.
  if (budget) return budget < INDIE_BUDGET_MAX;
  return isIndieStudio(r.studio);
}

const load = unstable_cache(
  async (): Promise<IndieSpotlight> => {
    const admin = createAdminClient();
    const seasonYear = currentSeasonYear();
    const { from, to } = seasonWindow(seasonYear);
    const today = new Date().toISOString().slice(0, 10);
    const select = "id, tmdb_id, title, poster_url, release_date, studio, original_language, popularity, movie_stats(budget_usd, box_office_usd)";

    const { data: season } = await admin.from("movies").select(select).gte("release_date", from).lte("release_date", to).not("poster_url", "is", null);
    const seasonIndie = ((season ?? []) as unknown as Row[]).filter((r) => (r.original_language ?? "en") === "en" && isIndie(r));

    // Everything still to come that we track (this season and beyond)…
    const { data: future } = await admin.from("movies").select(select).gte("release_date", today).not("poster_url", "is", null);
    const ours = ((future ?? []) as unknown as Row[]).filter((r) => (r.original_language ?? "en") === "en" && isIndie(r)).map(toIndie);
    // …plus upcoming releases from indie distributors straight from TMDB, so the list isn't thin.
    const tmdbIds = new Map(((future ?? []) as unknown as (Row & { tmdb_id?: number })[]).map((r) => [r.tmdb_id, r.id]));
    const companyIds = (await Promise.all(INDIE_DISTRIBUTORS.map((n) => searchCompanyId(n).catch(() => null)))).filter((x): x is number => !!x);
    const discovered = (await discoverUpcomingByCompanies(companyIds, today).catch(() => []))
      .filter((t) => t.poster_path && !FRANCHISE.test(t.title))
      .map((t): IndieMovie => ({
        id: `tmdb-${t.id}`,
        href: tmdbIds.get(t.id) ? `/movies/${tmdbIds.get(t.id)}` : `/film/${t.id}`,
        title: t.title,
        posterUrl: tmdbPosterUrl(t.poster_path!, "w342"),
        releaseDate: t.release_date || null,
        studio: null,
        budgetUsd: null,
        grossUsd: null,
        multiple: null,
        profitPts: null,
      }));
    const seen = new Set(ours.map((m) => m.title.toLowerCase()));
    const upcoming = [...ours, ...discovered.filter((d) => !seen.has(d.title.toLowerCase()))]
      .sort((a, b) => (a.releaseDate || "9999").localeCompare(b.releaseDate || "9999"))
      .slice(0, 24);

    // Breakouts: cheap movies that earned the most times their budget (any year we track).
    const { data: past } = await admin.from("movies").select(select).lte("release_date", today).not("poster_url", "is", null).limit(2000);
    const breakouts = ((past ?? []) as unknown as Row[])
      .map(toIndie)
      .filter((m) => m.budgetUsd && m.budgetUsd < INDIE_BUDGET_MAX && m.multiple && m.multiple >= 2 && !FRANCHISE.test(m.title))
      .sort((a, b) => (b.multiple ?? 0) - (a.multiple ?? 0))
      .slice(0, 12);

    // Directors behind this season's indies.
    const ids = [...new Set([...ours.map((m) => m.id), ...seasonIndie.map((r) => r.id)])];
    let directors: IndieDirector[] = [];
    if (ids.length) {
      const { data: credits } = await admin.from("movie_credits").select("person_id, movie_id").eq("role", "director").in("movie_id", ids);
      const personIds = [...new Set((credits ?? []).map((c) => c.person_id))];
      const { data: people } = personIds.length
        ? await admin.from("people").select("id, name, profile_url").in("id", personIds)
        : { data: [] };
      const titleById = new Map([...seasonIndie.map((r) => [r.id, r.title] as const), ...ours.map((m) => [m.id, m.title] as const)]);
      const byId = new Map((people ?? []).map((p) => [p.id, p]));
      const seen = new Set<string>();
      directors = (credits ?? [])
        .filter((c) => byId.has(c.person_id) && !seen.has(c.person_id) && seen.add(c.person_id))
        .map((c) => {
          const p = byId.get(c.person_id)!;
          return { personId: p.id, name: p.name, photoUrl: p.profile_url, movieTitle: titleById.get(c.movie_id) ?? "" };
        })
        .slice(0, 12);
    }
    // Pad thin catalog data with famous indie breakouts.
    if (breakouts.length < 12) {
      const have = new Set(breakouts.map((b) => b.title.toLowerCase()));
      const legends = await Promise.all(
        INDIE_LEGENDS.filter((l) => !have.has(l.title.toLowerCase())).map(async (l): Promise<IndieMovie> => {
          let poster: string | null = null;
          try {
            const hit = (await tmdbSearch(l.title, l.year)).find((h) => h.poster_path);
            poster = hit?.poster_path ? tmdbPosterUrl(hit.poster_path, "w342") : null;
          } catch {
            /* poster is optional */
          }
          const budget = l.budget * 1e6;
          const gross = l.domestic * 1e6;
          return {
            id: `legend-${l.title}`,
            href: null,
            title: `${l.title} (${l.year})`,
            posterUrl: poster,
            releaseDate: null,
            studio: null,
            budgetUsd: budget,
            grossUsd: gross,
            multiple: Math.round(gross / budget),
            profitPts: Math.round(profitPoints(gross, budget)),
          };
        }),
      );
      breakouts.push(...legends.sort((a, b) => (b.multiple ?? 0) - (a.multiple ?? 0)).slice(0, 12 - breakouts.length));
    }
    return { upcoming, breakouts, directors };
  },
  ["indie-spotlight"],
  { revalidate: 3600 },
);

export async function getIndieSpotlight(): Promise<IndieSpotlight> {
  if (USE_MOCK_SUPPORTING_DATA || !process.env.SUPABASE_SERVICE_ROLE_KEY) return { upcoming: [], breakouts: [], directors: [] };
  try {
    return await load();
  } catch {
    return { upcoming: [], breakouts: [], directors: [] };
  }
}
