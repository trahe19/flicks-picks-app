/** Phone notification categories (shared by the server and the settings screen). */
export type PushCategory = "social" | "challenges" | "guild" | "movies";
export const PUSH_CATEGORIES: Array<{ key: PushCategory; label: string; hint: string }> = [
  { key: "social", label: "Likes, comments & follows", hint: "When someone interacts with your posts or follows you" },
  { key: "challenges", label: "Arcade challenges", hint: "Invites, joins and rematches" },
  { key: "guild", label: "Guild news", hint: "Trades, playoffs, lineup reminders" },
  { key: "movies", label: "Movie reminders", hint: "Release days and rating nudges for your watchlist" },
];
export type PushPrefs = Partial<Record<PushCategory, boolean>>;

/** Which category a notification kind belongs to. */
export function pushCategory(kind: string): PushCategory {
  if (/^(rating_|post_|follow)/.test(kind)) return "social";
  if (kind.startsWith("duel")) return "challenges";
  if (/^(trade|playoff|lineup|draft|guild|matchup|vault|invite)/.test(kind)) return "guild";
  return "movies";
}
