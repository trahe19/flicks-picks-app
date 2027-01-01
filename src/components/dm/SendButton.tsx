"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { SendToFriendsDialog } from "./SendToFriendsDialog";
import type { DmAttachment } from "@/services/dm.service";

/** Send one thing to friends in messages (for outside links, where a copy-link menu isn't needed). */
export function SendButton({ attachment, label = "Send", className }: { attachment: DmAttachment; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
        className={className ?? "inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 text-xs font-semibold text-foreground/85 hover:border-primary/60 hover:text-primary"}
      >
        <Send className="size-3" /> {label}
      </button>
      <SendToFriendsDialog open={open} onOpenChange={setOpen} attachment={attachment} />
    </>
  );
}
