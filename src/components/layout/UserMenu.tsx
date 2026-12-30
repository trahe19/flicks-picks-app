"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { DropdownMenu } from "radix-ui";
import { useState } from "react";
import { UserRound, Sparkles, BellRing, Info, LogOut, Bookmark, Settings, Crown, ListOrdered, Clapperboard, Share, Check, ShieldCheck, Film } from "lucide-react";
import { streakTitle } from "@/utils/visit-streak";
import { shareApp } from "@/lib/share-app";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { createClient } from "@/lib/supabase/client";

const ITEMS = [
  { href: "/u/me", label: "My profile", icon: UserRound },
  { href: "/log", label: "Log what you've seen", icon: Check },
  { href: "/u/me?tab=watchlist", label: "Watchlist", icon: Bookmark },
  { href: "/u/me?tab=lists", label: "My lists", icon: ListOrdered },
  { href: "/following", label: "Followed actors & directors", icon: BellRing },
  { href: "/studio", label: "Studio", icon: Clapperboard },
  { href: "/wrapped", label: "My Wrapped", icon: Sparkles },
  { href: "/premium", label: "Premium", icon: Crown },
  { href: "/how-to-play", label: "How to play", icon: Info },
  { href: "/profile", label: "Settings", icon: Settings },
];

/** Avatar menu: everything personal lives here so the main nav stays short. */
export function UserMenu({ name, avatar, initials, premium = false, userId, admin = false, streak = 0 }: { name: string; avatar: string | null; initials: string; premium?: boolean; userId?: string; admin?: boolean; streak?: number }) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button aria-label="Your account" className="rounded-full ring-offset-background transition hover:ring-2 hover:ring-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <Avatar className="size-8">
            <AvatarImage src={avatar ?? undefined} className="object-cover" />
            <AvatarFallback className="text-xs">{initials}</AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} className="z-50 w-56 rounded-xl border border-white/10 bg-popover p-1.5 shadow-2xl animate-in fade-in zoom-in-95">
          <p className="flex items-center gap-1.5 truncate px-2.5 py-2 text-sm font-semibold">
            <span className="truncate">{name}</span>
            {premium && <Crown className="size-3.5 shrink-0 text-amber-400" aria-label="Premium" />}
          </p>
          {streak > 0 && (
            <p className="flex items-center gap-1.5 px-2.5 pb-2 text-xs text-muted-foreground">
              <Film className="size-3.5 text-primary" /> {streak}-day streak{streakTitle(streak) ? ` · ${streakTitle(streak)}` : ""}
            </p>
          )}
          <DropdownMenu.Separator className="my-1 h-px bg-white/10" />
          <DropdownMenu.Item
            onSelect={async (e) => {
              // On a computer (no share sheet) keep the menu open to show "Link copied".
              if (!navigator.share) e.preventDefault();
              const how = await shareApp(userId);
              if (how === "copied") {
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }
            }}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-primary outline-none data-[highlighted]:bg-white/8"
          >
            {copied ? <Check className="size-4" /> : <Share className="size-4" />} {copied ? "Link copied" : "Invite friends to FlicksPicks"}
          </DropdownMenu.Item>
          {admin && (
            <>
              <DropdownMenu.Item asChild>
                <Link href="/admin" className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-primary outline-none data-[highlighted]:bg-white/8">
                  <ShieldCheck className="size-4" /> Admin dashboard
                </Link>
              </DropdownMenu.Item>
              <DropdownMenu.Separator className="my-1 h-px bg-white/10" />
            </>
          )}
          {ITEMS.map(({ href, label, icon: Icon }) => (
            <DropdownMenu.Item key={href} asChild>
              <Link href={href} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-white/8">
                <Icon className="size-4 text-muted-foreground" /> {label}
              </Link>
            </DropdownMenu.Item>
          ))}
          <DropdownMenu.Separator className="my-1 h-px bg-white/10" />
          <DropdownMenu.Item
            onSelect={async () => {
              await createClient().auth.signOut();
              router.push("/");
              router.refresh();
            }}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-muted-foreground outline-none data-[highlighted]:bg-white/8"
          >
            <LogOut className="size-4" /> Sign out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
