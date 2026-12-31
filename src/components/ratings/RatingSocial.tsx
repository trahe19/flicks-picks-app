"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ThumbsUp, ThumbsDown, MessageCircle, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ShareButton } from "@/components/social/ShareButton";
import { reactAction, commentsAction, addCommentAction, deleteCommentAction } from "@/app/actions/social";
import type { RatingSocial as Social, RatingComment } from "@/services/social.service";

function ago(iso: string): string {
  const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins}m`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h}h`;
  return `${Math.round(h / 24)}d`;
}

/** Like / dislike / comment row under a rating. Comments open in place. */
export function RatingSocial({ ratingId, initial, signedIn, defaultOpen = false, initialComments = null }: { ratingId: string; initial: Social; signedIn: boolean; defaultOpen?: boolean; initialComments?: RatingComment[] | null }) {
  const [s, setS] = useState(initial);
  const [open, setOpen] = useState(defaultOpen);
  const [comments, setComments] = useState<RatingComment[] | null>(initialComments);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function react(v: 1 | -1) {
    if (!signedIn) return;
    const next: 1 | -1 | 0 = s.mine === v ? 0 : v;
    const prev = s;
    // Optimistic count update.
    setS({
      ...s,
      mine: next,
      likes: s.likes - (s.mine === 1 ? 1 : 0) + (next === 1 ? 1 : 0),
      dislikes: s.dislikes - (s.mine === -1 ? 1 : 0) + (next === -1 ? 1 : 0),
    });
    start(async () => {
      const r = await reactAction(ratingId, next);
      if (r.error || !r.social) {
        setS(prev);
        setError(r.error ?? null);
      } else setS(r.social);
    });
  }

  function toggleComments() {
    const o = !open;
    setOpen(o);
    if (o && comments === null) start(async () => setComments((await commentsAction(ratingId)).comments));
  }

  function post() {
    if (!text.trim()) return;
    start(async () => {
      const r = await addCommentAction(ratingId, text);
      if (r.error || !r.comments) return setError(r.error ?? null);
      setComments(r.comments);
      setS((x) => ({ ...x, comments: r.comments!.length }));
      setText("");
      setError(null);
    });
  }

  function remove(id: string) {
    start(async () => {
      const r = await deleteCommentAction(ratingId, id);
      if (r.error || !r.comments) return setError(r.error ?? null);
      setComments(r.comments);
      setS((x) => ({ ...x, comments: r.comments!.length }));
    });
  }

  const btn = "inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs tabular-nums transition hover:bg-white/8 disabled:opacity-60";
  return (
    <div className="mt-1.5">
      <div className="-ml-2 flex items-center gap-1 text-muted-foreground">
        <button type="button" onClick={() => react(1)} disabled={!signedIn} aria-pressed={s.mine === 1} aria-label="Like" className={cn(btn, s.mine === 1 && "text-primary")}>
          <ThumbsUp className={cn("size-3.5", s.mine === 1 && "fill-current")} /> {s.likes || ""}
        </button>
        <button type="button" onClick={() => react(-1)} disabled={!signedIn} aria-pressed={s.mine === -1} aria-label="Dislike" className={cn(btn, s.mine === -1 && "text-rose-400")}>
          <ThumbsDown className={cn("size-3.5", s.mine === -1 && "fill-current")} /> {s.dislikes || ""}
        </button>
        <button type="button" onClick={toggleComments} aria-expanded={open} className={cn(btn, open && "text-foreground")}>
          <MessageCircle className="size-3.5" /> {s.comments ? `${s.comments}` : "Comment"}
        </button>
        <ShareButton path={`/r/${ratingId}`} text="Check this out on FlicksPicks" className={btn} />
      </div>

      {open && (
        <div className="mt-2 space-y-2 border-l border-white/10 pl-3">
          {comments === null ? (
            <p className="text-xs text-muted-foreground">Loading…</p>
          ) : (
            comments.map((c) => (
              <div key={c.id} className="group text-sm">
                <Link href={`/u/${c.user_id}`} className="font-medium hover:underline">{c.name}</Link>{" "}
                <span className="[overflow-wrap:anywhere]">{c.body}</span>
                <span className="ml-1.5 text-xs text-muted-foreground">{ago(c.at)}</span>
                {c.canDelete && (
                  <button type="button" onClick={() => remove(c.id)} aria-label="Delete comment" className="ml-1 align-middle text-muted-foreground opacity-60 hover:text-destructive group-hover:opacity-100">
                    <X className="inline size-3" />
                  </button>
                )}
              </div>
            ))
          )}
          {signedIn ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                post();
              }}
              className="flex gap-2"
            >
              <input
                value={text}
                onChange={(e) => setText(e.target.value.slice(0, 500))}
                placeholder="Add a comment"
                className="min-w-0 flex-1 rounded-full bg-background px-3 py-1.5 text-sm ring-1 ring-white/10 focus:outline-none focus:ring-primary/60"
              />
              <button type="submit" disabled={pending || !text.trim()} className="rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50">
                Post
              </button>
            </form>
          ) : (
            <Link href="/login" className="text-xs font-medium text-primary hover:underline">Sign in to comment</Link>
          )}
        </div>
      )}
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}
