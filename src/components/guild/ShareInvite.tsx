"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Mail, MessageSquare, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inviteLink, inviteMessage, inviteSubject, type InviteInfo } from "@/utils/invite";

/**
 * Invite friends: one tap sends a ready-made message (what FlicksPicks is, the guild, the link and code)
 * through the phone's share sheet, a text, an email, or the clipboard.
 */
export function ShareInvite({ invite }: { invite: InviteInfo }) {
  const [origin, setOrigin] = useState("https://flicks-picks-app.vercel.app");
  const [copied, setCopied] = useState<"message" | "code" | null>(null);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- browser-only values, read after mount */
    setOrigin(window.location.origin);
    setCanShare(typeof navigator !== "undefined" && "share" in navigator);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);
  const link = inviteLink(origin, invite.code);
  const message = inviteMessage(invite, link);

  async function copy(kind: "message" | "code") {
    const text = kind === "message" ? message : invite.code;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      window.prompt("Copy this:", text);
    }
  }

  async function share() {
    try {
      await navigator.share({ title: inviteSubject(invite), text: message });
    } catch {
      /* closed the share sheet */
    }
  }

  return (
    <div className="space-y-3">
      <p className="whitespace-pre-line rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">{message}</p>
      <div className="flex flex-wrap items-center gap-2">
        {canShare && (
          <Button type="button" size="sm" onClick={share}>
            <Send className="mr-1 size-3.5" /> Send invite
          </Button>
        )}
        <Button type="button" size="sm" variant={canShare ? "outline" : "default"} onClick={() => copy("message")}>
          {copied === "message" ? <Check className="mr-1 size-3.5" /> : <Copy className="mr-1 size-3.5" />}
          {copied === "message" ? "Copied" : "Copy message"}
        </Button>
        {!canShare && (
        <>
        <Button type="button" size="sm" variant="outline" asChild>
          <a href={`sms:?&body=${encodeURIComponent(message)}`}>
            <MessageSquare className="mr-1 size-3.5" /> Text
          </a>
        </Button>
        <Button type="button" size="sm" variant="outline" asChild>
          <a href={`mailto:?subject=${encodeURIComponent(inviteSubject(invite))}&body=${encodeURIComponent(message)}`}>
            <Mail className="mr-1 size-3.5" /> Email
          </a>
        </Button>
        </>
        )}
        <button type="button" onClick={() => copy("code")} className="ml-auto rounded-md border px-2 py-1 font-mono text-xs text-muted-foreground hover:text-foreground" title="Copy the invite code">
          {copied === "code" ? "Code copied" : invite.code}
        </button>
      </div>
    </div>
  );
}
