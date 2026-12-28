"use client";

import { useState } from "react";
import { Check, UserPlus } from "lucide-react";
import { cn } from "@/lib/utils";

/** Your personal invite link: friends who sign up from it follow you, and you follow them back. */
export function InviteFriendsButton({ userId, className }: { userId: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = `${window.location.origin}/?ref=${userId}`;
    const text = "Join me on FlicksPicks, the fantasy movie league.";
    try {
      if (navigator.share) await navigator.share({ title: "FlicksPicks", text, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      /* cancelled */
    }
  };
  return (
    <button onClick={share} className={cn("inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium hover:border-primary/60", className)}>
      {copied ? <Check className="size-4 text-primary" /> : <UserPlus className="size-4" />}
      {copied ? "Link copied" : "Invite friends"}
    </button>
  );
}
