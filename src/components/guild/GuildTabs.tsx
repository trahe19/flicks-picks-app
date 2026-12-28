"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, MessageCircle, Shirt, Swords, Trophy, Vault, Users, ListOrdered, Settings, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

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
    <nav className="-mx-4 mb-6 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
      {tabs.map(({ href, label, icon }) => {
        const target = `${base}${href}`;
        const active = href === "" ? pathname === base : pathname.startsWith(target);
        const Icon = icon ? ICONS[icon] : null;
        return (
          <Link
            key={label}
            href={target}
            className={cn(
              "flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm font-medium transition",
              active
                ? "border-primary/60 bg-primary/15 text-foreground"
                : "border-white/10 text-muted-foreground hover:border-white/25 hover:text-foreground",
            )}
          >
            {Icon && <Icon className={cn("size-4", active && "text-primary")} />}
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
