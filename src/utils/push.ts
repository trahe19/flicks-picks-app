/** Phone notification categories (shared by the server and the settings screen). Every category is
 * on until the person turns it off. */
export type PushCategory = "friends" | "social" | "daily" | "highlights" | "challenges" | "guild" | "movies";
export const PUSH_CATEGORIES: Array<{ key: PushCategory; label: string; hint: string }> = [
  { key: "friends", label: "Friends' posts", hint: "When people you follow post to the Lobby (once a day per friend at most)" },
  { key: "social", label: "Likes, comments & follows", hint: "When someone interacts with your posts or follows you" },
  { key: "daily", label: "Daily games", hint: "A reminder when you haven't played today's Movie Quiz" },
  { key: "highlights", label: "What's new", hint: "The list of the week, a new monthly challenge, and other things going on" },
  { key: "challenges", label: "Arcade challenges", hint: "Invites, joins and rematches" },
  { key: "guild", label: "Guild news", hint: "Trades, playoffs, lineup reminders" },
  { key: "movies", label: "Movie reminders", hint: "Release days and rating nudges for your watchlist" },
];
export const PUSH_KEYS = PUSH_CATEGORIES.map((c) => c.key);
export type PushPrefs = Partial<Record<PushCategory, boolean>>;

/** Which category a notification kind belongs to. */
export function pushCategory(kind: string): PushCategory {
  if (kind === "friend_post") return "friends";
  if (kind === "daily_quiz") return "daily";
  if (kind.startsWith("highlight")) return "highlights";
  if (/^(rating_|post_|follow)/.test(kind)) return "social";
  if (kind.startsWith("duel")) return "challenges";
  if (/^(trade|playoff|lineup|draft|guild|matchup|vault|invite)/.test(kind)) return "guild";
  return "movies";
}
