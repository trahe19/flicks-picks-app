"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { dmUnreadAction } from "@/app/actions/dm";

/** Header button to your messages, with a count of unread conversations. */
export function MessagesLink() {
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    let live = true;
    const load = async () => {
      if (document.hidden) return;
      const r = await dmUnreadAction();
      if (live) setUnread(r.unread);
    };
    void load();
    const t = setInterval(load, 30000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [pathname]);
  return (
    <Link href="/messages" aria-label={unread ? `Messages, ${unread} unread` : "Messages"} title="Messages" className="relative rounded-full p-1.5 text-foreground/90 transition hover:text-primary">
      <MessageCircle className="size-5" />
      {unread > 0 && (
        <span className="num absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[11px] leading-none text-primary-foreground">{unread > 9 ? "9+" : unread}</span>
      )}
    </Link>
  );
}
