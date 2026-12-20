import { Home, Film, Newspaper, Info, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Extra path prefixes that should light this tab up. */
  match?: string[];
}

/**
 * One source of truth for the site's top-level destinations. The league is the
 * product, so "Home" (your leagues) comes first; Movies and News support it.
 * The Arcade lives inside Movies and the avatar menu, not up here.
 */
export const SIGNED_IN_NAV: NavItem[] = [
  { href: "/dashboard", label: "My League", icon: Home, match: ["/guilds", "/matchups"] },
  { href: "/top", label: "Movies", icon: Film, match: ["/movies", "/arcade", "/talent", "/indie"] },
  { href: "/news", label: "News", icon: Newspaper },
];

export const SIGNED_OUT_NAV: NavItem[] = [
  { href: "/how-to-play", label: "How it works", icon: Info },
  { href: "/top", label: "Movies", icon: Film, match: ["/movies", "/arcade", "/talent", "/indie"] },
  { href: "/news", label: "News", icon: Newspaper },
];

export function isActive(item: NavItem, pathname: string): boolean {
  return [item.href, ...(item.match ?? [])].some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
