"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { deletePostAction } from "@/app/actions/posts";
import { cn } from "@/lib/utils";

/**
 * Delete your own post: tap the trash, then confirm. `afterHref` sends you somewhere after
 * (used on a post's own page); otherwise the post just disappears from where it is.
 */
export function DeletePost({ kind, id, afterHref, className, compact }: { kind: "rating" | "post"; id: string; afterHref?: string; className?: string; compact?: boolean }) {
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLSpanElement>(null);
  const router = useRouter();
  const stop = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };
  const remove = (e: React.MouseEvent) => {
    stop(e);
    start(async () => {
      const r = await deletePostAction(kind, id);
      if (r.error) return setError(r.error);
      if (afterHref) return router.push(afterHref);
      const box = ref.current?.closest("[data-post]") as HTMLElement | null;
      if (box) box.style.display = "none";
      router.refresh();
    });
  };
  if (!asking)
    return (
      <span ref={ref} className={className}>
        <button
          type="button"
          aria-label="Delete post"
          title="Delete post"
          onClick={(e) => {
            stop(e);
            setAsking(true);
          }}
          className={cn("flex items-center justify-center rounded-full text-muted-foreground transition hover:text-rose-400", compact ? "size-7 bg-black/60 text-white/80" : "size-7")}
        >
          <Trash2 className="size-3.5" />
        </button>
      </span>
    );
  return (
    <span ref={ref} className={cn("flex items-center gap-1.5 rounded-full bg-black/80 px-2 py-1 text-xs text-white", className)} onClick={stop}>
      {error ? (
        <span className="text-rose-300">{error}</span>
      ) : (
        <>
          <span>{kind === "rating" ? "Remove post?" : "Delete post?"}</span>
          <button type="button" disabled={pending} onClick={remove} className="font-semibold text-rose-400 hover:underline">
            {pending ? "…" : "Delete"}
          </button>
          <button
            type="button"
            onClick={(e) => {
              stop(e);
              setAsking(false);
            }}
            className="text-white/70 hover:text-white"
          >
            Cancel
          </button>
        </>
      )}
    </span>
  );
}
