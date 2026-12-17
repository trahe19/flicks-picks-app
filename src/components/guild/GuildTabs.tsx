"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

interface GuildTabsProps {
  guildId: string;
}

const TABS = [
  { href: "", label: "Overview" },
  { href: "/draft", label: "Draft" },
  { href: "/lineup", label: "My Lineup" },
  { href: "/matchups", label: "Matchups" },
  { href: "/vault", label: "Vault" },
  { href: "/trades", label: "Trades" },
  { href: "/playoffs", label: "Playoffs" },
  { href: "/roster", label: "Rosters" },
  { href: "/critics", label: "Critics" },
];

export function GuildTabs({ guildId }: GuildTabsProps) {
  const pathname = usePathname();
  const base = `/guilds/${guildId}`;
  return (
    <nav className="-mx-1 mb-6 flex gap-1 overflow-x-auto border-b pb-px">
      {TABS.map(({ href, label }) => {
        const target = `${base}${href}`;
        const active = href === "" ? pathname === base : pathname.startsWith(target);
        return (
          <Link
            key={label}
            href={target}
            className={cn(
              "whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
