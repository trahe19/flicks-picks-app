"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { MessagesSquare } from "lucide-react";
import { shareArcadeAction } from "@/app/actions/challenge";
import type { ShareGame } from "@/services/arcade-stats.service";

/** "Share to the Lobby" for a finished Arcade round. */
export function ShareToLobby({ game, roundKey, detail }: { game: ShareGame; roundKey: string; detail?: string }) {
  const [postId, setPostId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [caption, setCaption] = useState("");
  if (postId)
    return (
      <Link href={`/r/${postId}`} className="inline-flex items-center gap-2 rounded-full border border-primary/50 px-4 py-2 text-sm font-semibold text-primary">
        <MessagesSquare className="size-4" /> Shared to the Lobby
      </Link>
    );
  return (
    <span className="inline-flex w-full max-w-sm flex-col items-center gap-2">
      <input
        value={caption}
        onChange={(e) => setCaption(e.target.value.slice(0, 500))}
        placeholder="Add a caption (optional)"
        className="w-full rounded-full border bg-background px-4 py-2 text-sm"
      />
      <button
        disabled={pending}
        onClick={() =>
          start(async () => {
            // The server saves the score a moment after the round ends; give it a beat on retry.
            let r = await shareArcadeAction(game, roundKey, detail, caption);
            if (r.error && r.error.startsWith("Finish")) {
              await new Promise((ok) => setTimeout(ok, 1500));
              r = await shareArcadeAction(game, roundKey, detail, caption);
            }
            if (r.id) setPostId(r.id);
            else setError(r.error ?? "Couldn't share that.");
          })
        }
        className="inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-sm font-semibold hover:border-primary/60"
      >
        <MessagesSquare className="size-4" /> {pending ? "Sharing…" : "Share to the Lobby"}
      </button>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </span>
  );
}
