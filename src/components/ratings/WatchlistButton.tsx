"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { watchlistAction } from "@/app/actions/library";

export function WatchlistButton({ movieId, initial, signedIn }: { movieId: string; initial: boolean; signedIn: boolean }) {
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  if (!signedIn) {
    return (
      <Button variant="outline" size="sm" asChild className="gap-1.5">
        <Link href="/login"><Bookmark className="size-4" /> Watchlist</Link>
      </Button>
    );
  }
  return (
    <Button
      variant={on ? "secondary" : "outline"}
      size="sm"
      disabled={pending}
      className="gap-1.5"
      onClick={() =>
        start(async () => {
          const r = await watchlistAction({ movieId, on: !on });
          if (!r.error) setOn(!on);
        })
      }
    >
      {on ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}
      {on ? "On your watchlist" : "Add to watchlist"}
    </Button>
  );
}
