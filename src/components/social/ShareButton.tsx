"use client";

import { useEffect, useRef, useState } from "react";
import { Link2, MessageCircle, Send } from "lucide-react";
import { shareLink } from "@/lib/share-app";
import { SendToFriendsDialog } from "@/components/dm/SendToFriendsDialog";
import type { DmAttachment } from "@/services/dm.service";

/**
 * Send something to someone: to friends in FlicksPicks messages, or anywhere else with the phone's
 * share sheet (texts, Instagram, WhatsApp…) or a copied link.
 */
export function ShareButton({
  path,
  text,
  label = "Share",
  className,
  iconOnly = false,
  attachment,
}: {
  path: string;
  text?: string;
  label?: string;
  className?: string;
  iconOnly?: boolean;
  /** What the card looks like in a chat. Things on FlicksPicks fill in their own title and picture. */
  attachment?: Partial<DmAttachment>;
}) {
  const [copied, setCopied] = useState(false);
  const [menu, setMenu] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);
  const card: DmAttachment = { kind: "link", path, title: text ?? "Link", ...attachment } as DmAttachment;
  return (
    <span ref={ref} className="relative inline-flex">
      <button type="button" onClick={() => setMenu((v) => !v)} aria-label={label} title={label} aria-expanded={menu} className={className}>
        <Send className="size-3.5 shrink-0" />
        {iconOnly ? copied && <span>Copied</span> : <span>{copied ? "Link copied" : label}</span>}
      </button>
      {menu && (
        <span className="absolute right-0 top-full z-30 mt-1 w-48 overflow-hidden rounded-xl border border-white/10 bg-popover text-sm shadow-xl">
          <button
            type="button"
            className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-white/5"
            onClick={() => {
              setMenu(false);
              setSendOpen(true);
            }}
          >
            <MessageCircle className="size-4 text-primary" /> Send to friends
          </button>
          <button
            type="button"
            className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-white/5"
            onClick={async () => {
              setMenu(false);
              if ((await shareLink(path, text)) === "copied") {
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }
            }}
          >
            <Link2 className="size-4 text-muted-foreground" /> Share or copy link
          </button>
        </span>
      )}
      <SendToFriendsDialog open={sendOpen} onOpenChange={setSendOpen} attachment={card} />
    </span>
  );
}
