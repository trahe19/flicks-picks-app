"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { shareLink } from "@/lib/share-app";

/** Send a page to someone: the phone's share sheet (texts, Instagram, WhatsApp…), or copy the link. */
export function ShareButton({ path, text, label = "Share", className, iconOnly = false }: { path: string; text?: string; label?: string; className?: string; iconOnly?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        if ((await shareLink(path, text)) === "copied") {
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        }
      }}
      aria-label={label}
      title={label}
      className={className}
    >
      <Send className="size-3.5 shrink-0" />
      {iconOnly ? copied && <span>Copied</span> : <span>{copied ? "Link copied" : label}</span>}
    </button>
  );
}
