"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, MessageCircle, Shirt, Swords, Trophy, Vault, Users, ListOrdered, Settings, type LucideIcon } from "lucide-react";

export interface GuildTab {
  href: string;
  label: string;
  /** Icon key (see ICONS). Strings, so the server layout can pass tabs to this client component. */
  icon?: keyof typeof ICONS;
}

const ICONS = {
  overview: LayoutDashboard,
  team: Shirt,
  matchups: Swords,
  playoffs: Trophy,
  vault: Vault,
  league: Users,
  draft: ListOrdered,
  settings: Settings,
  chat: MessageCircle,
} satisfies Record<string, LucideIcon>;

/** Section tabs as pills with icons. Used for a guild (guildId) or any other section (basePath). */
export function GuildTabs({ guildId, basePath, tabs }: { guildId?: string; basePath?: string; tabs: GuildTab[] }) {
  const pathname = usePathname();
  const base = basePath ?? `/guilds/${guildId}`;
  return (
    <nav className="filmstrip mb-6" aria-label="Guild sections">
      {tabs.map(({ href, label, icon }) => {
        const target = `${base}${href}`;
        const active = href === "" ? pathname === base : pathname.startsWith(target);
        const Icon = icon ? ICONS[icon] : null;
        return (
          <Link
            key={label}
            href={target}
            aria-current={active ? "page" : undefined}
            className="filmstrip-tab"
          >
            {Icon && <Icon className="size-4 -mt-0.5" />}
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
