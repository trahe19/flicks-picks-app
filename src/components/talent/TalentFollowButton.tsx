"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Bell, BellRing } from "lucide-react";
import { cn } from "@/lib/utils";
import { followTalentAction } from "@/app/actions/talent";

interface Props {
  tmdbId: number;
  name: string;
  profileUrl: string | null;
  role: "actor" | "director";
  following: boolean;
  followers: number;
  signedIn: boolean;
}

/** Follow an actor or director; their upcoming movies show up on /following. */
export function TalentFollowButton({ tmdbId, name, profileUrl, role, following, followers, signedIn }: Props) {
  const [on, setOn] = useState(following);
  const [count, setCount] = useState(followers);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!signedIn) {
    return (
      <Link href={`/login?next=/talent/${tmdbId}`} className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
        <Bell className="size-4" /> Follow
      </Link>
    );
  }

  const toggle = () =>
    start(async () => {
      setError(null);
      const next = !on;
      setOn(next);
      setCount((c) => c + (next ? 1 : -1));
      const r = await followTalentAction({ tmdbId, name, profileUrl, role, follow: next });
      if (r.error) {
        setOn(!next);
        setCount((c) => c + (next ? -1 : 1));
        setError(r.error);
      }
    });

  return (
    <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-start">
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        className={cn(
          "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition",
          on ? "bg-white/8 text-foreground ring-1 ring-white/15 hover:ring-white/30" : "bg-primary text-primary-foreground hover:brightness-110",
        )}
      >
        {on ? <BellRing className="size-4" /> : <Bell className="size-4" />}
        {on ? "Following" : "Follow"}
      </button>
      {count > 0 && <span className="text-sm text-muted-foreground">{count} follower{count === 1 ? "" : "s"}</span>}
      {on && (
        <Link href="/following" className="text-sm text-primary hover:underline">
          See what&apos;s coming
        </Link>
      )}
      {error && <span className="text-xs text-destructive">{error}</span>}
    </div>
  );
}
