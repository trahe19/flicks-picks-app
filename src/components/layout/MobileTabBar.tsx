"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserRound, LogIn } from "lucide-react";
import { cn } from "@/lib/utils";
import { isActive, SIGNED_IN_NAV, SIGNED_OUT_NAV } from "@/config/navigation";

/**
 * Phone navigation: a fixed bottom bar with 5 thumb-reachable tabs, like Sleeper
 * or Letterboxd. Hidden in the live draft room so it never covers the pick button.
 */
export function MobileTabBar({ signedIn, avatar }: { signedIn: boolean; avatar: string | null }) {
  const pathname = usePathname() ?? "";
  if (pathname.includes("/draft")) return null;
  const items = signedIn ? SIGNED_IN_NAV : SIGNED_OUT_NAV.slice(0, 3);
  const meActive = pathname.startsWith("/profile") || pathname.startsWith("/people") || pathname.startsWith("/u/");

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
      <div className={cn("grid h-16", signedIn ? "grid-cols-5" : "grid-cols-4")}>
        {items.map((item) => {
          const active = isActive(item, pathname);
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href} className="flex flex-col items-center justify-center gap-1">
              <span className={cn("flex h-7 w-12 items-center justify-center rounded-full transition", active && "bg-primary/20")}>
                <Icon className={cn("size-5", active ? "text-primary" : "text-muted-foreground")} />
              </span>
              <span className={cn("text-[10px] font-medium", active ? "text-foreground" : "text-muted-foreground")}>{item.label}</span>
            </Link>
          );
        })}
        <Link href={signedIn ? "/profile" : "/login"} className="flex flex-col items-center justify-center gap-1">
          <span className={cn("flex h-7 w-12 items-center justify-center rounded-full", meActive && "bg-primary/20")}>
            {signedIn && avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatar} alt="" className="size-6 rounded-full object-cover" />
            ) : signedIn ? (
              <UserRound className={cn("size-5", meActive ? "text-primary" : "text-muted-foreground")} />
            ) : (
              <LogIn className="size-5 text-primary" />
            )}
          </span>
          <span className="text-[10px] font-medium text-muted-foreground">{signedIn ? "Me" : "Sign in"}</span>
        </Link>
      </div>
    </nav>
  );
}
