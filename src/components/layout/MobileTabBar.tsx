"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserRound, LogIn } from "lucide-react";
import { cn } from "@/lib/utils";
import { isActive, SIGNED_IN_NAV, SIGNED_OUT_NAV } from "@/config/navigation";

/**
 * Phone navigation: a fixed bottom bar of thumb-reachable tabs, like Sleeper
 * or Letterboxd. Hidden in the live draft room so it never covers the pick button.
 */
export function MobileTabBar({ signedIn, avatar }: { signedIn: boolean; avatar: string | null }) {
  const pathname = usePathname() ?? "";
  if (pathname.includes("/draft")) return null;
  const items = signedIn ? SIGNED_IN_NAV : SIGNED_OUT_NAV;
  const meActive = pathname.startsWith("/profile") || pathname.startsWith("/u/");

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
      <div className="grid h-16" style={{ gridTemplateColumns: `repeat(${items.length + 1}, minmax(0, 1fr))` }}>
        {items.map((item) => {
          const active = isActive(item, pathname);
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href} className="flex flex-col items-center justify-center gap-1">
              <span className="flex h-7 w-11 items-center justify-center">
                <Icon filled={active} className={cn("size-6", active ? "text-primary" : "text-muted-foreground")} />
              </span>
              <span className={cn("text-[10px] font-medium", active ? "text-foreground" : "text-muted-foreground")}>{item.label}</span>
              <span aria-hidden className={cn("size-1 rounded-full", active ? "bg-primary shadow-[0_0_6px_#f5b942]" : "bg-transparent")} />
            </Link>
          );
        })}
        <Link href={signedIn ? "/u/me" : "/login"} className="flex flex-col items-center justify-center gap-1">
          <span className="flex h-7 w-12 items-center justify-center">
            {signedIn && avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatar} alt="" className="size-6 rounded-full object-cover" />
            ) : signedIn ? (
              <UserRound className={cn("size-5", meActive ? "text-primary" : "text-muted-foreground")} />
            ) : (
              <LogIn className="size-5 text-primary" />
            )}
          </span>
          <span className={cn("text-[10px] font-medium", meActive ? "text-foreground" : "text-muted-foreground")}>{signedIn ? "Me" : "Sign in"}</span>
          <span aria-hidden className={cn("size-1 rounded-full", meActive ? "bg-primary shadow-[0_0_6px_#f5b942]" : "bg-transparent")} />
        </Link>
      </div>
    </nav>
  );
}
