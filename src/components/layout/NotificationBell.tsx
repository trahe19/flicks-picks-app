"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { DropdownMenu } from "radix-ui";
import { Bell } from "lucide-react";
import { notificationsAction, markReadAction, unreadAction } from "@/app/actions/library";
import type { NotificationRow } from "@/types/database";
import { cn } from "@/lib/utils";

function ago(iso: string): string {
  const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins}m`;
  const h = Math.round(mins / 60);
  return h < 24 ? `${h}h` : `${Math.round(h / 24)}d`;
}

/** The bell: likes, comments, follows, trades, release-day nudges and guild news. */
export function NotificationBell({ initialUnread }: { initialUnread: number }) {
  const [unread, setUnread] = useState(initialUnread);
  const [items, setItems] = useState<NotificationRow[] | null>(null);
  const [, start] = useTransition();

  // Keep the badge current: check every 30s while the tab is visible, and right away on return.
  useEffect(() => {
    let stop = false;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const n = await unreadAction().catch(() => null);
      if (!stop && n !== null) setUnread(n);
    };
    const id = setInterval(check, 30000);
    document.addEventListener("visibilitychange", check);
    return () => {
      stop = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  // The red count on the Home Screen icon follows the bell (and clears once you've read them).
  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    if (unread > 0) void nav.setAppBadge?.(unread).catch(() => {});
    else void nav.clearAppBadge?.().catch(() => {});
  }, [unread]);

  const onOpen = (open: boolean) => {
    if (!open) return;
    start(async () => {
      const r = await notificationsAction();
      setItems(r.items);
      if (r.unread) {
        await markReadAction();
        setUnread(0);
      }
    });
  };

  return (
    <DropdownMenu.Root onOpenChange={onOpen}>
      <DropdownMenu.Trigger asChild>
        <button aria-label={unread ? `${unread} new notifications` : "Notifications"} className="relative rounded-full p-2 text-muted-foreground transition hover:text-foreground">
          <Bell className="size-5" />
          {unread > 0 && (
            <span className="absolute right-0.5 top-0.5 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} className="z-50 w-80 max-w-[calc(100vw-1rem)] rounded-xl border border-white/10 bg-popover p-1.5 shadow-2xl">
          <p className="px-2.5 py-2 text-sm font-semibold">Notifications</p>
          <DropdownMenu.Separator className="my-1 h-px bg-white/10" />
          {items === null ? (
            <p className="px-2.5 py-4 text-sm text-muted-foreground">Loading…</p>
          ) : items.length === 0 ? (
            <p className="px-2.5 py-4 text-sm text-muted-foreground">Nothing yet. Add movies to your watchlist and we&apos;ll tell you when they open.</p>
          ) : (
            <div className="max-h-96 overflow-y-auto">
              {items.map((n) => (
                <DropdownMenu.Item key={n.id} asChild>
                  <Link href={n.href ?? "#"} className={cn("block rounded-lg px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-white/8", !n.read_at && "bg-primary/5")}>
                    <p className="font-medium leading-snug">{n.title}</p>
                    {n.body && <p className="text-xs text-muted-foreground">{n.body}</p>}
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{ago(n.created_at)} ago</p>
                  </Link>
                </DropdownMenu.Item>
              ))}
            </div>
          )}
          <DropdownMenu.Separator className="my-1 h-px bg-white/10" />
          <DropdownMenu.Item asChild>
            <Link href="/profile#notifications" className="block rounded-lg px-2.5 py-2 text-xs font-medium text-primary outline-none data-[highlighted]:bg-white/8">
              Get these on your phone →
            </Link>
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
