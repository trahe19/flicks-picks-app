"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export interface NavItem {
  href: string;
  label: string;
}

/** Primary header links with an active state. */
export function SiteNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav className="flex items-center gap-0.5">
      {items.map(({ href, label }) => {
        const active = href === "/dashboard" ? pathname.startsWith("/dashboard") || pathname.startsWith("/guilds") : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors sm:px-3",
              active ? "text-foreground" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
