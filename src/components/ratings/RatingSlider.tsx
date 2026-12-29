"use client";

import { ReviewHint } from "@/components/ratings/ReviewHint";
import { useState, useTransition } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { formatScore, scoreTone, scoreWord } from "@/utils/rating";
import { rateAction, removeRatingAction } from "@/app/actions/ratings";
import { PostPrompt } from "@/components/ratings/PostPrompt";
import type { RatingRole } from "@/types/database";
import { ownWords } from "@/utils/own-words";

interface Props {
  movieId: string;
  role: RatingRole;
  personId?: string | null;
  initial: number | null;
  initialReview?: string | null;
  signedIn: boolean;
  canRate: boolean;
  compact?: boolean;
  withReview?: boolean;
}

/** 1.0–10.0 rating in tenths: drag, or type an exact number. */
export function RatingSlider({ movieId, role, personId, initial, initialReview, signedIn, canRate, compact, withReview }: Props) {
  const [saved, setSaved] = useState<number | null>(initial);
  const [value, setValue] = useState<number>(initial ?? 7);
  const [review, setReview] = useState(initialReview ?? "");
  const [savedReview, setSavedReview] = useState(initialReview ?? "");
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [askPost, setAskPost] = useState(false);

  if (!canRate) return <p className="text-xs text-muted-foreground">Rating opens on release day.</p>;
  if (!signedIn) {
    return (
      <Link href="/login" className="text-xs font-medium text-primary hover:underline">
        Sign in to rate
      </Link>
    );
  }

  const dirty = editing && (value !== saved || (withReview && review !== savedReview));
  const save = () =>
    start(async () => {
      setError(null);
      const r = await rateAction({ movieId, role, personId, score: value, ...(withReview ? { review } : {}) });
      if (r.error) return setError(r.error);
      setSaved(value);
      setSavedReview(review);
      setEditing(false);
      if (r.posted === false) setAskPost(true);
    });
  const remove = () =>
    start(async () => {
      const r = await removeRatingAction(movieId, role, personId);
      if (r.error) return setError(r.error);
      setSaved(null);
      setReview("");
      setSavedReview("");
      setEditing(false);
    });

  if (!editing && askPost) {
    return (
      <div className="flex w-full basis-full flex-col items-end gap-2 sm:basis-auto">
        <span className={cn("text-sm font-semibold tabular-nums", saved != null && scoreTone(saved))}>{saved != null ? formatScore(saved) : ""} <span className="text-xs font-normal text-muted-foreground">yours</span></span>
        <PostPrompt movieId={movieId} role={role} personId={personId} initialCaption={savedReview} onClose={() => setAskPost(false)} compact />
      </div>
    );
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className={cn(
          "inline-flex items-baseline gap-1.5 rounded-md border px-2 py-1 text-sm transition hover:border-primary/60",
          saved == null && "border-dashed text-muted-foreground"
        )}
      >
        {saved == null ? (
          "Rate"
        ) : (
          <>
            <span className={cn("font-semibold tabular-nums", scoreTone(saved))}>{formatScore(saved)}</span>
            <span className="text-xs text-muted-foreground">yours</span>
          </>
        )}
      </button>
    );
  }

  return (
    <div className={cn("space-y-2", compact ? "w-full max-w-xs" : "w-full")}>
      <div className="flex items-center gap-3">
        <input
          type="range"
          min={1}
          max={10}
          step={0.1}
          value={value}
          onChange={(e) => setValue(Number(e.target.value))}
          className="h-2 flex-1 cursor-pointer accent-cyan-300"
          aria-label="Your rating"
        />
        <input
          type="number"
          min={1}
          max={10}
          step={0.1}
          value={value}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (Number.isFinite(n)) setValue(Math.min(10, Math.max(1, Math.round(n * 10) / 10)));
          }}
          className={cn("w-16 rounded-md border bg-background px-2 py-1 text-center font-semibold tabular-nums", scoreTone(value))}
          aria-label="Exact rating"
        />
      </div>
      {!compact && <p className={cn("text-xs", scoreTone(value))}>{scoreWord(value)}</p>}
      {withReview && (
        <textarea {...ownWords}
          value={review}
          onChange={(e) => setReview(e.target.value.slice(0, 500))}
          placeholder="Add a short review (optional)"
          rows={2}
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      )}
      {withReview && <ReviewHint text={review} />}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={save}
          disabled={pending || !dirty}
          className="rounded-md bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground disabled:opacity-50"
        >
          {pending ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={() => setEditing(false)} className="text-xs text-muted-foreground hover:text-foreground">
          Cancel
        </button>
        {saved != null && (
          <button type="button" onClick={remove} disabled={pending} className="ml-auto text-xs text-muted-foreground hover:text-destructive">
            Remove
          </button>
        )}
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
