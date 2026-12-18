"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export interface GuildTab {
  href: string;
  label: string;
}

/** Section tabs. Used for a guild (guildId) or any other section (basePath). */
export function GuildTabs({ guildId, basePath, tabs }: { guildId?: string; basePath?: string; tabs: GuildTab[] }) {
  const pathname = usePathname();
  const base = basePath ?? `/guilds/${guildId}`;
  return (
    <nav className="-mx-1 mb-6 flex gap-1 overflow-x-auto border-b pb-px">
      {tabs.map(({ href, label }) => {
        const target = `${base}${href}`;
        const active = href === "" ? pathname === base : pathname.startsWith(target);
        return (
          <Link
            key={label}
            href={target}
            className={cn(
              "whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
