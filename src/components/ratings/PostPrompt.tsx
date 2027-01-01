"use client";

import { REVIEW_MAX } from "@/utils/review-limit";
import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, Popcorn } from "lucide-react";
import { postRatingAction } from "@/app/actions/ratings";
import { StillPicker } from "@/components/ratings/StillPicker";
import { SongList } from "@/components/ratings/SongList";
import type { SoundtrackSong } from "@/services/soundtrack.service";
import type { RatingRole } from "@/types/database";
import { cn } from "@/lib/utils";

/**
 * Shown right after you rate something: write a caption and post it to the Lobby, or keep it to
 * yourself (it still counts toward scores and your profile).
 */
export function PostPrompt({
  movieId,
  role,
  personId,
  initialCaption,
  onClose,
  compact,
}: {
  movieId: string;
  role: RatingRole;
  personId?: string | null;
  initialCaption?: string | null;
  onClose: () => void;
  compact?: boolean;
}) {
  const [caption, setCaption] = useState(initialCaption ?? "");
  const [song, setSong] = useState<SoundtrackSong | null>(null);
  const [still, setStill] = useState<string | null>(null);
  const withStill = role === "movie" || role === "actor" || role === "director";
  const [posted, setPosted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (posted)
    return (
      <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-400">
        <Check className="size-3.5" /> Posted to the{" "}
        <Link href="/lobby" className="underline underline-offset-2">Lobby</Link>
      </p>
    );

  return (
    <div className={cn("space-y-2 rounded-xl border border-primary/30 bg-primary/5 p-3", compact && "w-full")}>
      <p className="flex items-center gap-1.5 text-sm font-semibold">
        <Popcorn className="size-4 text-primary" /> Share it in the Lobby?
      </p>
      <textarea
        value={caption}
        onChange={(e) => setCaption(e.target.value.slice(0, REVIEW_MAX))}
        placeholder="Write a caption or a quick review (optional)"
        rows={compact ? 2 : 3}
        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
      />
      {withStill && <StillPicker movieId={movieId} personId={role === "movie" ? null : personId} value={still} onChange={setStill} />}
      {role === "soundtrack" && (
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Song that plays with your post</p>
          <SongList movieId={movieId} selected={song?.preview ?? null} onPick={setSong} max={30} />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await postRatingAction({ movieId, role, personId, posted: true, caption, ...(role === "soundtrack" ? { track: song } : {}), ...(withStill ? { still } : {}) });
              if (r.error) setError(r.error);
              else setPosted(true);
            })
          }
          className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
        >
          {pending ? "Posting…" : "Post to the Lobby"}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            // Keep the caption as your review even if you don't post.
            if (caption.trim() !== (initialCaption ?? "").trim() || still)
              postRatingAction({ movieId, role, personId, posted: false, caption, ...(still ? { still } : {}) }).catch(() => {});
            onClose();
          }}
          className="text-xs text-muted-foreground hover:text-foreground"
        >
          Just save it
        </button>
        <span className="ml-auto text-[10px] text-muted-foreground">{caption.length}/{REVIEW_MAX}</span>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
