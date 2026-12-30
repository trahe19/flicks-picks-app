"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Minus, Plus, PenLine } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatScore, scoreTone, scoreWord } from "@/utils/rating";
import { rateAction, rateTmdbAction, removeRatingAction } from "@/app/actions/ratings";
import { PostPrompt } from "@/components/ratings/PostPrompt";
import { ownWords } from "@/utils/own-words";

interface Props {
  /** Our movie id, or… */
  movieId?: string;
  /** …a TMDB id for movies we don't track yet (the first rating adds them). */
  tmdbId?: number;
  initial: number | null;
  initialReview?: string | null;
  /** You saw it before this year (so it stays out of your Wrapped). */
  initialWatchedEarlier?: boolean;
  /** How everyone rated it, 10 buckets (index 0 = 1). */
  distribution: number[];
  site: { avg: number; count: number } | null;
  signedIn: boolean;
  canRate: boolean;
}

const clamp = (n: number) => Math.min(10, Math.max(1, Math.round(n * 10) / 10));
const bucketOf = (n: number) => Math.min(10, Math.max(1, Math.floor(n))) - 1;

/**
 * One-tap rating that doubles as the ratings chart. Each column is how many people
 * gave that score; tap a column to rate that whole number, or drag across for tenths (7.4, 8.8…).
 * Fine-tune with −/+ and add a short review if you want.
 */
export function RatingBar({ movieId, tmdbId, initial, initialReview, initialWatchedEarlier, distribution, site, signedIn, canRate }: Props) {
  const router = useRouter();
  const [saved, setSaved] = useState<number | null>(initial);
  const [preview, setPreview] = useState<number | null>(null);
  const [dist, setDist] = useState(distribution);
  const [review, setReview] = useState(initialReview ?? "");
  const [savedReview, setSavedReview] = useState(initialReview ?? "");
  const [showReview, setShowReview] = useState(false);
  const [thisYear, setThisYear] = useState(!initialWatchedEarlier);
  const [error, setError] = useState<string | null>(null);
  const [askPost, setAskPost] = useState(false);
  const [pending, start] = useTransition();
  const dragging = useRef(false);
  const startX = useRef(0);
  const moved = useRef(false);
  const barRef = useRef<HTMLDivElement>(null);

  const total = dist.reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...dist);
  const shown = preview ?? saved;
  const interactive = canRate && signedIn;

  function valueAt(clientX: number): number {
    const r = barRef.current!.getBoundingClientRect();
    const x = Math.min(Math.max(clientX - r.left, 0), r.width - 1);
    // Each column covers one whole number; position inside the column picks the tenth.
    const col = Math.floor((x / r.width) * 10);
    const within = (x / r.width) * 10 - col;
    return clamp(col + 1 + Math.min(0.9, Math.floor(within * 10) / 10));
  }

  function save(score: number, withReview?: string, watchedThisYear: boolean = thisYear) {
    const prev = saved;
    const watchedEarlier = !watchedThisYear;
    // Optimistic: move this person's vote in the chart right away.
    setDist((d) => {
      const n = [...d];
      if (prev != null) n[bucketOf(prev)] = Math.max(0, n[bucketOf(prev)] - 1);
      n[bucketOf(score)]++;
      return n;
    });
    setSaved(score);
    setError(null);
    setThisYear(watchedThisYear);
    start(async () => {
      if (movieId) {
        const r = await rateAction({ movieId, role: "movie", score, watchedEarlier, ...(withReview !== undefined ? { review: withReview } : {}) });
        if (r.error) {
          setError(r.error);
          setSaved(prev);
          setDist(distribution);
          return;
        }
        if (withReview !== undefined) setSavedReview(withReview);
        if (r.posted === false && withReview === undefined) setAskPost(true);
      } else if (tmdbId) {
        const r = await rateTmdbAction({ tmdbId, score, watchedEarlier, ...(withReview !== undefined ? { review: withReview } : {}) });
        if (r.error || !r.movieId) {
          setError(r.error ?? "Couldn't save your rating.");
          setSaved(prev);
          setDist(distribution);
          return;
        }
        // The movie now has a full page with everyone's ratings.
        router.push(`/movies/${r.movieId}`);
      }
    });
  }

  function remove() {
    if (!movieId || saved == null) return;
    const prev = saved;
    setDist((d) => {
      const n = [...d];
      n[bucketOf(prev)] = Math.max(0, n[bucketOf(prev)] - 1);
      return n;
    });
    setSaved(null);
    start(async () => {
      const r = await removeRatingAction(movieId, "movie");
      if (r.error) {
        setError(r.error);
        setSaved(prev);
        setDist(distribution);
      }
    });
  }

  return (
    <section className="space-y-4 rounded-2xl bg-card p-5 ring-1 ring-white/8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">{saved != null ? "Your rating" : canRate ? (signedIn ? "Tap a number to rate · drag for decimals" : "Ratings") : "Ratings"}</p>
          <p className={cn("font-[family-name:var(--font-display)] text-4xl font-semibold tabular-nums", shown != null ? scoreTone(shown) : "text-white/30")}>
            {shown != null ? formatScore(shown) : "–"}
            {shown != null && <span className="ml-2 align-middle font-sans text-sm font-medium text-muted-foreground">{scoreWord(shown)}</span>}
          </p>
        </div>
        <div className="text-right">
          <p className="text-sm text-muted-foreground">FlicksPicks score</p>
          <p className="font-[family-name:var(--font-display)] text-2xl font-semibold tabular-nums">
            {site ? formatScore(site.avg) : "–"}
            <span className="ml-1.5 font-sans text-xs font-normal text-muted-foreground">
              {total ? `${total} rating${total === 1 ? "" : "s"}` : "no ratings yet"}
            </span>
          </p>
        </div>
      </div>

      {/* Chart + rating control in one */}
      <div
        ref={barRef}
        role={interactive ? "slider" : undefined}
        aria-label="Rate from 1 to 10"
        aria-valuemin={1}
        aria-valuemax={10}
        aria-valuenow={saved ?? undefined}
        tabIndex={interactive ? 0 : -1}
        onKeyDown={(e) => {
          if (!interactive) return;
          const base = saved ?? 7;
          if (e.key === "ArrowRight" || e.key === "ArrowUp") save(clamp(base + 0.1));
          if (e.key === "ArrowLeft" || e.key === "ArrowDown") save(clamp(base - 0.1));
        }}
        onPointerDown={(e) => {
          if (!interactive) return;
          dragging.current = true;
          startX.current = e.clientX;
          moved.current = false;
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          setPreview(valueAt(e.clientX));
        }}
        onPointerMove={(e) => {
          if (!interactive) return;
          if (dragging.current && Math.abs(e.clientX - startX.current) > 6) moved.current = true;
          if (dragging.current || e.pointerType === "mouse") setPreview(dragging.current ? valueAt(e.clientX) : Math.floor(valueAt(e.clientX)));
        }}
        onPointerUp={(e) => {
          if (!interactive || !dragging.current) return;
          dragging.current = false;
          // A tap gives the whole number you tapped; dragging gives tenths.
          const v = moved.current ? valueAt(e.clientX) : Math.floor(valueAt(e.clientX));
          setPreview(null);
          save(v);
        }}
        onPointerLeave={() => {
          if (!dragging.current) setPreview(null);
        }}
        className={cn("grid h-28 touch-none select-none grid-cols-10 items-end gap-1.5 outline-none", interactive && "cursor-pointer focus-visible:ring-2 focus-visible:ring-primary rounded-lg")}
      >
        {dist.map((count, i) => {
          const n = i + 1;
          const mine = saved != null && bucketOf(saved) === i;
          const lit = shown != null && n <= Math.floor(shown);
          const h = total ? Math.max(8, Math.round((count / max) * 100)) : 8;
          return (
            <div key={n} className="flex h-full flex-col justify-end" title={`${count} rated ${n}`}>
              <div
                className={cn(
                  "w-full rounded-t-md transition-all duration-150",
                  mine ? "bg-primary" : lit ? "bg-primary/45" : "bg-white/12",
                )}
                style={{ height: `${h}%` }}
              />
            </div>
          );
        })}
      </div>
      <div className="grid grid-cols-10 gap-1.5 text-center text-xs tabular-nums text-muted-foreground">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className={cn(saved != null && bucketOf(saved) === i && "font-semibold text-primary")}>{i + 1}</span>
        ))}
      </div>

      {interactive && (
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={thisYear}
            disabled={pending}
            onChange={(e) => {
              const v = e.target.checked;
              if (saved != null) save(saved, undefined, v);
              else setThisYear(v);
            }}
            className="size-4 accent-[var(--primary)]"
          />
          <span>Watched this year</span>
          <span className="text-xs text-muted-foreground">{thisYear ? "Counts toward your Wrapped" : "Seen before, so it stays out of your Wrapped"}</span>
        </label>
      )}

      {!canRate && <p className="text-xs text-muted-foreground">Rating opens on release day.</p>}
      {canRate && !signedIn && (
        <Link href="/login" className="inline-block text-sm font-medium text-primary hover:underline">Sign in to rate</Link>
      )}

      {interactive && saved != null && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Fine-tune</span>
          <button type="button" onClick={() => save(clamp(saved - 0.1))} disabled={pending} className="rounded-full p-1.5 ring-1 ring-white/15 hover:ring-primary/60" aria-label="Lower by 0.1">
            <Minus className="size-3.5" />
          </button>
          <button type="button" onClick={() => save(clamp(saved + 0.1))} disabled={pending} className="rounded-full p-1.5 ring-1 ring-white/15 hover:ring-primary/60" aria-label="Raise by 0.1">
            <Plus className="size-3.5" />
          </button>
          {movieId && (
            <button type="button" onClick={() => setShowReview((v) => !v)} className="ml-2 inline-flex items-center gap-1 text-primary hover:underline">
              <PenLine className="size-3.5" /> {savedReview ? "Edit review" : "Add a review"}
            </button>
          )}
          {movieId && (
            <button type="button" onClick={remove} disabled={pending} className="ml-auto text-xs text-muted-foreground hover:text-destructive">
              Remove rating
            </button>
          )}
        </div>
      )}

      {showReview && saved != null && (
        <div className="space-y-2">
          <textarea {...ownWords}
            value={review}
            onChange={(e) => setReview(e.target.value.slice(0, 500))}
            placeholder="What did you think? (optional, 500 characters)"
            rows={3}
            className="w-full rounded-xl bg-background px-3 py-2 text-sm ring-1 ring-white/10 focus:outline-none focus:ring-primary/60"
          />
          <button
            type="button"
            onClick={() => {
              save(saved, review);
              setShowReview(false);
            }}
            disabled={pending || review === savedReview}
            className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
          >
            Save review
          </button>
        </div>
      )}
      {askPost && movieId && saved != null && !showReview && (
        <PostPrompt
          movieId={movieId}
          role="movie"
          initialCaption={savedReview}
          onClose={() => setAskPost(false)}
        />
      )}
      {savedReview && !showReview && !askPost && <p className="text-sm text-muted-foreground">&ldquo;{savedReview}&rdquo;</p>}
      {pending && <p className="text-xs text-muted-foreground">Saving…</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </section>
  );
}
