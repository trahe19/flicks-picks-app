/**
 * Premium plan. Free stays generous: leagues, drafts, ratings, the Arcade and the basic tools
 * are free. Premium adds room and depth.
 */
export const FREE_GUILD_LIMIT = 2;
export const PREMIUM_GUILD_LIMIT = 100;

/** Oldest season the simulator can replay on Premium. */
export const SIM_OLDEST_SEASON = 2015;

export const PREMIUM_PERKS = [
  { title: "Unlimited guilds", body: `Free covers ${FREE_GUILD_LIMIT} guilds (created or joined). Premium has no cap.` },
  {
    title: "Live Arcade challenges",
    body: "Play friends in real time in every daily game: Movie Quiz, Frame by Frame, Movie Grid and Higher or Lower with up to 8 players, GOAT Draft with up to 4. Match chat and one nudge per invite included. Everyone in the match needs Premium.",
  },
  { title: "Custom scoring", body: "As commissioner, turn scoring categories and bonuses on or off for your guild." },
  { title: "Strict lineups", body: "As commissioner, turn off auto-fill so a spot nobody sets scores nothing." },
  { title: "The why behind projections", body: "See why each movie is projected where it is, plus every start-or-sit tip each month (free shows the top 3)." },
  { title: "Advanced trade and draft analysis", body: "Month-by-month trade impact, and draft grades with the reasoning behind them." },
  { title: "Simulator back to 2015", body: "Replay any season since 2015. Free replays last season." },
  { title: "Monthly Challenge practice", body: "Replay the Monthly Challenge for random past months, unlimited, and track your accuracy." },
  { title: "Mock any season", body: "Mock draft any season since 2000. Free covers last season and the upcoming one." },
  { title: "Early Wrapped", body: "Your year in movies two days before everyone else." },
  { title: "Gold badge", body: "A gold Premium badge next to your name everywhere on FlicksPicks." },
] as const;

/** Seasons someone can replay in the simulator. */
export function simSeasons(premium: boolean, now: Date = new Date()): number[] {
  const latest = now.getUTCMonth() + 1 >= 4 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  if (!premium) return [latest];
  const out: number[] = [];
  for (let y = latest; y >= SIM_OLDEST_SEASON; y--) out.push(y);
  return out;
}
