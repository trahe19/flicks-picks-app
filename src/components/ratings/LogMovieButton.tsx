"use client";

import { ReviewHint } from "@/components/ratings/ReviewHint";
import { useEffect, useRef, useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Plus, Search, Bookmark, BookmarkCheck } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatScore, scoreTone, scoreWord } from "@/utils/rating";
import { rateAction, rateTmdbAction } from "@/app/actions/ratings";
import { watchlistAction } from "@/app/actions/library";
import { ownWords } from "@/utils/own-words";

type Hit = { id: string; title: string; poster_url: string | null; release_date: string | null; href: string; outsidePool?: boolean };

/** Where a search hit lives: our movie id, or a TMDB id for anything else ever made. */
function target(h: Hit): { movieId?: string; tmdbId?: number } {
  const m = /^\/movies\/([0-9a-f-]{36})/.exec(h.href);
  if (m) return { movieId: m[1] };
  const t = /^\/film\/(\d+)/.exec(h.href);
  return t ? { tmdbId: Number(t[1]) } : {};
}

/** "Log a movie": search any movie, slide a score, done in seconds. Or save it to your watchlist. */
export function LogMovieButton({ compact }: { compact?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [picked, setPicked] = useState<Hit | null>(null);
  const [score, setScore] = useState(7);
  const [review, setReview] = useState("");
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [watched, setWatched] = useState(false);
  const [thisYear, setThisYear] = useState(true);
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (q.trim().length < 2) return;
    timer.current = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(q.trim())}`).then((x) => x.json());
        setHits((r.movies ?? []).slice(0, 8));
      } catch {
        setHits([]);
      }
    }, 250);
  }, [q]);

  const reset = () => {
    setQ("");
    setHits([]);
    setPicked(null);
    setScore(7);
    setReview("");
    setMsg(null);
    setWatched(false);
    setThisYear(true);
  };

  const today = new Date().toISOString().slice(0, 10);
  const released = !picked?.release_date || picked.release_date <= today;

  const save = () =>
    picked &&
    start(async () => {
      const t = target(picked);
      const r = t.movieId
        ? await rateAction({ movieId: t.movieId, role: "movie", score, review: review || null, watchedEarlier: !thisYear })
        : t.tmdbId
          ? await rateTmdbAction({ tmdbId: t.tmdbId, score, review: review || null, watchedEarlier: !thisYear })
          : { error: "Couldn't find that movie." };
      if (r.error) return setMsg({ text: r.error, error: true });
      setMsg({ text: `Logged ${picked.title}: ${formatScore(score)}` });
      router.refresh();
      setTimeout(() => {
        setOpen(false);
        reset();
      }, 900);
    });

  const toggleWatch = () =>
    picked &&
    start(async () => {
      const r = await watchlistAction({ ...target(picked), on: !watched });
      if (r.error) return setMsg({ text: r.error, error: true });
      setWatched(!watched);
      setMsg({ text: !watched ? "Added to your watchlist. We'll ping you when it opens." : "Removed from your watchlist." });
    });

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)} className={cn("gap-1 font-semibold", compact && "px-2")} aria-label="Log a movie">
        <Plus className="size-4" />
        {!compact && <span className="hidden sm:inline">Log</span>}
      </Button>
      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
        <DialogContent className="max-w-md">
          <DialogTitle>{picked ? picked.title : "Log a movie"}</DialogTitle>
          <DialogDescription>{picked ? (released ? "How was it?" : "Not out yet. Save it to your watchlist.") : "Search any movie, new or old."}</DialogDescription>

          {!picked ? (
            <div className="space-y-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Movie title" className="w-full rounded-md border bg-background py-2 pl-9 pr-3 text-sm" />
              </div>
              {!q.trim() && (
                <a href="/log" className="block rounded-lg border border-dashed px-3 py-2.5 text-sm hover:border-primary/60">
                  <span className="font-medium">Logging a bunch?</span>{" "}
                  <span className="text-muted-foreground">Tap through movies you&apos;ve probably seen instead.</span>
                </a>
              )}
              <ul className="max-h-80 space-y-1 overflow-y-auto">
                {hits.map((h) => (
                  <li key={h.href}>
                    <button onClick={() => setPicked(h)} className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-white/5">
                      {h.poster_url ? (
                        <Image src={h.poster_url} alt="" width={32} height={48} className="h-12 w-8 shrink-0 rounded object-cover" unoptimized />
                      ) : (
                        <span className="h-12 w-8 shrink-0 rounded bg-muted" />
                      )}
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{h.title}</span>
                        <span className="text-xs text-muted-foreground">{h.release_date?.slice(0, 4) ?? ""}</span>
                      </span>
                    </button>
                  </li>
                ))}
                {q.trim().length >= 2 && hits.length === 0 && <li className="p-2 text-sm text-muted-foreground">No matches yet…</li>}
              </ul>
            </div>
          ) : (
            <div className="space-y-4">
              {released && (
                <>
                  <div className="text-center">
                    <p className={cn("text-5xl font-black tabular-nums", scoreTone(score))}>{formatScore(score)}</p>
                    <p className={cn("text-sm", scoreTone(score))}>{scoreWord(score)}</p>
                  </div>
                  <input type="range" min={1} max={10} step={0.1} value={score} onChange={(e) => setScore(Number(e.target.value))} className="w-full accent-[var(--primary)]" aria-label="Your rating" />
                  <textarea {...ownWords} value={review} onChange={(e) => setReview(e.target.value.slice(0, 500))} placeholder="A few words (optional)" rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
                  <ReviewHint text={review} />
                  <label className="flex cursor-pointer items-center gap-2 text-sm">
                    <input type="checkbox" checked={thisYear} onChange={(e) => setThisYear(e.target.checked)} className="size-4 accent-[var(--primary)]" />
                    <span>Watched this year</span>
                    {!thisYear && <span className="text-xs text-muted-foreground">Won&apos;t count in your Wrapped</span>}
                  </label>
                </>
              )}
              <div className="flex flex-wrap items-center gap-2">
                {released && (
                  <Button onClick={save} disabled={pending}>
                    {pending ? "Saving…" : "Save rating"}
                  </Button>
                )}
                <Button variant="outline" onClick={toggleWatch} disabled={pending} className="gap-1.5">
                  {watched ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}
                  {watched ? "On watchlist" : "Watchlist"}
                </Button>
                <button onClick={() => setPicked(null)} className="ml-auto text-xs text-muted-foreground hover:text-foreground">Pick another</button>
              </div>
              {msg && <p className={cn("text-sm", msg.error ? "text-destructive" : "text-emerald-400")}>{msg.text}</p>}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
