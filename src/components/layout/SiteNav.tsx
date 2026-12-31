"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { isActive, SIGNED_IN_NAV, SIGNED_OUT_NAV } from "@/config/navigation";

/** Desktop header links. On phones the bottom tab bar takes over. */
export function SiteNav({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname() ?? "";
  const items = signedIn ? SIGNED_IN_NAV : SIGNED_OUT_NAV;
  return (
    <nav className="hidden items-center gap-1 md:flex">
      {items.map((item) => {
        const active = isActive(item, pathname);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
              active ? "bg-white/10 text-foreground" : "text-muted-foreground hover:bg-white/5 hover:text-foreground",
            )}
          >
            <Icon filled={active} className={cn("size-4", active && "text-primary")} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
