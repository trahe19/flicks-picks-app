"use client";

import { useState } from "react";
import { Check, Copy, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ShareInviteProps {
  inviteCode: string;
}

export function ShareInvite({ inviteCode }: ShareInviteProps) {
  const [copied, setCopied] = useState<"code" | "link" | null>(null);

  async function copy(kind: "code" | "link") {
    const text =
      kind === "code" ? inviteCode : `${window.location.origin}/guilds/join?code=${encodeURIComponent(inviteCode)}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      window.prompt("Copy this:", text);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <code className="rounded-md border px-2 py-1 font-mono text-xs">{inviteCode}</code>
      <Button type="button" size="sm" variant="outline" onClick={() => copy("code")}>
        {copied === "code" ? <Check className="size-3.5 mr-1" /> : <Copy className="size-3.5 mr-1" />}
        {copied === "code" ? "Copied" : "Copy code"}
      </Button>
      <Button type="button" size="sm" onClick={() => copy("link")}>
        {copied === "link" ? <Check className="size-3.5 mr-1" /> : <Link2 className="size-3.5 mr-1" />}
        {copied === "link" ? "Link copied" : "Copy invite link"}
      </Button>
    </div>
  );
}
