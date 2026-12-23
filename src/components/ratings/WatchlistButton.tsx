"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Bookmark, BookmarkCheck, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { watchedAction, watchlistAction } from "@/app/actions/library";

/**
 * Watched + Watchlist, side by side. Marking a movie watched takes it off your watchlist and out
 * of your "For you" picks. A movie you've rated already counts as watched.
 */
export function WatchlistButton({
  movieId,
  initial,
  initialWatched = false,
  rated = false,
  signedIn,
}: {
  movieId: string;
  initial: boolean;
  initialWatched?: boolean;
  rated?: boolean;
  signedIn: boolean;
}) {
  const [on, setOn] = useState(initial);
  const [seen, setSeen] = useState(initialWatched || rated);
  const [pending, start] = useTransition();
  if (!signedIn) {
    return (
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" asChild className="gap-1.5">
          <Link href="/login"><Eye className="size-4" /> Watched</Link>
        </Button>
        <Button variant="outline" size="sm" asChild className="gap-1.5">
          <Link href="/login"><Bookmark className="size-4" /> Watchlist</Link>
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant={seen ? "secondary" : "outline"}
        size="sm"
        disabled={pending || (rated && seen)}
        title={rated ? "You rated this, so it's on your watched list" : undefined}
        className="gap-1.5"
        onClick={() =>
          start(async () => {
            const r = await watchedAction({ movieId, on: !seen });
            if (r.error) return;
            setSeen(!seen);
            if (!seen) setOn(false);
          })
        }
      >
        {seen ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
        {seen ? "Watched" : "Mark watched"}
      </Button>
      {!seen && (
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
      )}
    </div>
  );
}
