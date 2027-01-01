import { ClapperIcon, ControllerIcon, CupIcon, InfoIcon, LobbyIcon, NewspaperIcon, type NavIcon } from "@/components/brand/NavIcons";

export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
  /** Extra path prefixes that should light this tab up. */
  match?: string[];
}

/**
 * One source of truth for the site's top-level destinations (desktop header + phone tab bar).
 *  • Fantasy: the main FlicksPicks game. Your guilds, this month's matchups, today's games, friends' ratings.
 *  • Movies: scouting (coming soon, projections, actors & directors, mock draft, top rated).
 *  • Lobby: the social feed (friends' ratings, reviews, comments).
 *  • Arcade: every game, one tap from anywhere.
 *  • News.
 * Everything personal (profile, diary, lists, settings) lives in the avatar menu.
 */
export const SIGNED_IN_NAV: NavItem[] = [
  { href: "/dashboard", label: "Fantasy", icon: CupIcon, match: ["/guilds", "/matchups", "/simulate", "/projections", "/mock-draft", "/indie", "/fantasy-news"] },
  { href: "/lobby", label: "Lobby", icon: LobbyIcon, match: ["/r/"] },
  { href: "/top", label: "Movies", icon: ClapperIcon, match: ["/movies", "/film", "/talent", "/greats"] },
  { href: "/arcade", label: "Arcade", icon: ControllerIcon },
  { href: "/news", label: "News", icon: NewspaperIcon },
];

export const SIGNED_OUT_NAV: NavItem[] = [
  { href: "/how-to-play", label: "How to play", icon: InfoIcon },
  { href: "/top", label: "Movies", icon: ClapperIcon, match: ["/movies", "/film", "/talent", "/indie", "/greats", "/projections", "/mock-draft"] },
  { href: "/arcade", label: "Arcade", icon: ControllerIcon },
  { href: "/news", label: "News", icon: NewspaperIcon },
];

export function isActive(item: NavItem, pathname: string): boolean {
  return [item.href, ...(item.match ?? [])].some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
