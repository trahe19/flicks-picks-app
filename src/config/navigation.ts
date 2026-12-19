import { Home, Film, Gamepad2, Newspaper, Info, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Extra path prefixes that should light this tab up. */
  match?: string[];
}

/**
 * One source of truth for the site's top-level destinations. Kept to 4 so the
 * header and the mobile tab bar (plus "Me") stay at 5 or fewer, the usual limit
 * for a bottom tab bar.
 */
export const SIGNED_IN_NAV: NavItem[] = [
  { href: "/dashboard", label: "Home", icon: Home, match: ["/guilds", "/matchups"] },
  { href: "/top", label: "Movies", icon: Film, match: ["/movies"] },
  { href: "/arcade", label: "Arcade", icon: Gamepad2 },
  { href: "/news", label: "News", icon: Newspaper },
];

export const SIGNED_OUT_NAV: NavItem[] = [
  { href: "/top", label: "Movies", icon: Film, match: ["/movies"] },
  { href: "/arcade", label: "Arcade", icon: Gamepad2 },
  { href: "/news", label: "News", icon: Newspaper },
  { href: "/how-to-play", label: "How to Play", icon: Info },
];

export function isActive(item: NavItem, pathname: string): boolean {
  return [item.href, ...(item.match ?? [])].some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
