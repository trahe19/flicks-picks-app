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

/** Likely box office hit: blockbuster genre or franchise title, and in the upper part of the projections. */
export function isBoxOfficeHit(m: MovieWithStats, projectionRank: number | undefined, poolSize: number): boolean {
  if (isTalent(m)) return false;
  const big = m.genres.some((g) => BLOCKBUSTER_GENRES.has(g)) || FRANCHISE_TITLE.test(m.title);
  const high = projectionRank != null && projectionRank <= Math.max(10, Math.ceil(poolSize * 0.35));
  return big && high;
}

/** Academy favorite: prestige genre plus awards-season release or prestige studio, or strong reviews. */
export function isAcademyFavorite(m: MovieWithStats): boolean {
  if (isTalent(m)) return false;
  const s = m.stats;
  if ((s?.rt_score ?? 0) >= 88 || (s?.meta_score ?? 0) >= 80 || (s?.award_nominations ?? 0) >= 5) return true;
  const prestigeGenre = m.genres.some((g) => PRESTIGE_GENRES.has(g)) && !m.genres.includes("Horror");
  const month = m.release_date ? Number(m.release_date.slice(5, 7)) : 0;
  const awardsSeason = month >= 9;
  const prestigeStudio = PRESTIGE_STUDIOS.test(m.studio ?? "");
  return prestigeGenre && (awardsSeason || prestigeStudio);
}
