import { Home, Film, Newspaper, Info, Gamepad2, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Extra path prefixes that should light this tab up. */
  match?: string[];
}

/**
 * One source of truth for the site's top-level destinations (desktop header + phone tab bar).
 *  • Home: your guilds, this month's matchups, today's games and your friends' ratings.
 *  • Movies: scouting (coming soon, projections, actors & directors, mock draft, top rated).
 *  • Arcade: every game, one tap from anywhere.
 *  • News.
 * Everything personal (profile, diary, lists, settings) lives in the avatar menu.
 */
export const SIGNED_IN_NAV: NavItem[] = [
  { href: "/dashboard", label: "Home", icon: Home, match: ["/guilds", "/matchups", "/simulate"] },
  { href: "/top", label: "Movies", icon: Film, match: ["/movies", "/film", "/talent", "/indie", "/projections", "/mock-draft"] },
  { href: "/arcade", label: "Arcade", icon: Gamepad2 },
  { href: "/news", label: "News", icon: Newspaper },
];

export const SIGNED_OUT_NAV: NavItem[] = [
  { href: "/how-to-play", label: "How to play", icon: Info },
  { href: "/top", label: "Movies", icon: Film, match: ["/movies", "/film", "/talent", "/indie", "/projections", "/mock-draft"] },
  { href: "/arcade", label: "Arcade", icon: Gamepad2 },
  { href: "/news", label: "News", icon: Newspaper },
];

export function isActive(item: NavItem, pathname: string): boolean {
  return [item.href, ...(item.match ?? [])].some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
