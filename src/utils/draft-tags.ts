import type { MovieWithStats } from "@/types/movie";

/**
 * Pre-release scouting tags for the draft pool. Before a movie opens there are no reviews or grosses,
 * so these read the signals people actually use: genre, franchise, release window and studio.
 */

const BLOCKBUSTER_GENRES = new Set(["Action", "Adventure", "Animation", "Science Fiction", "Fantasy", "Family"]);
const PRESTIGE_GENRES = new Set(["Drama", "History", "War", "Music"]);
const PRESTIGE_STUDIOS = /\b(A24|Neon|Searchlight|Focus Features|Sony Pictures Classics|Annapurna|Mubi|Apple|Plan B|Bleecker Street|Fox Searchlight|Amazon MGM|Netflix)\b/i;
// "Part Two", "2", "II", "Returns", "Chapter", a colon subtitle: franchise signals.
const FRANCHISE_TITLE = /(\b(part|chapter|vol\.?|volume|returns|reloaded|rises)\b|\b(2|3|4|5|ii|iii|iv)\b|:)/i;

const isTalent = (m: MovieWithStats) => m.id.includes(":");

/** Both tags for a pool, worked out together (hits are the top of the movie projections only). */
export function tagPool(pool: MovieWithStats[]): { hits: Set<string>; academy: Set<string> } {
  const movies = pool.filter((m) => !isTalent(m));
  const byProj = [...movies].sort((a, b) => (b.projected ?? b.popularity ?? 0) - (a.projected ?? a.popularity ?? 0));
  const cutoff = Math.max(8, Math.ceil(movies.length * 0.15));
  const hits = new Set(byProj.slice(0, cutoff).filter((m) => m.genres.some((g) => BLOCKBUSTER_GENRES.has(g)) || FRANCHISE_TITLE.test(m.title)).map((m) => m.id));
  const academy = new Set(movies.filter(isAcademyFavorite).map((m) => m.id));
  return { hits, academy };
}

/**
 * Academy favorite: a prestige genre plus an awards-season release or a prestige studio. Reviews are
 * left out on purpose, so a replayed season can't peek at how a movie was received.
 */
export function isAcademyFavorite(m: MovieWithStats): boolean {
  if (isTalent(m)) return false;
  const prestigeGenre = m.genres.some((g) => PRESTIGE_GENRES.has(g)) && !m.genres.some((g) => g === "Horror" || g === "Animation" || g === "Family");
  const month = m.release_date ? Number(m.release_date.slice(5, 7)) : 0;
  const awardsSeason = month >= 9;
  const prestigeStudio = PRESTIGE_STUDIOS.test(m.studio ?? "");
  return prestigeGenre && (awardsSeason || prestigeStudio);
}
