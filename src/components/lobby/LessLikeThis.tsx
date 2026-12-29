"use client";

import { useState, useTransition } from "react";
import { MoreHorizontal } from "lucide-react";
import { lessLikeThisAction } from "@/app/actions/feed";

const KIND_LABEL: Record<string, string> = {
  rating: "ratings",
  quiz_daily: "quiz results",
  goat_daily: "GOAT Draft results",
  monthly_practice: "Monthly Challenge results",
  recast: "recasts",
  clip: "clips",
  edit: "edits",
  list: "lists",
};

/** Small "⋯" on a Lobby post: see less from this person or less of this kind of post. */
export function LessLikeThis({ authorId, authorName, kind }: { authorId: string; authorName: string; kind: string }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const pick = (k: "author" | "game", target: string, msg: string) =>
    start(async () => {
      const r = await lessLikeThisAction(k, target);
      setDone(r.error ?? msg);
      setOpen(false);
    });

  if (done) return <p className="px-1 pt-1 text-xs text-muted-foreground">{done}</p>;
  return (
    <div className="relative flex justify-end">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-label="Post options" className="rounded-full p-1 text-muted-foreground hover:bg-white/8 hover:text-foreground">
        <MoreHorizontal className="size-4" />
      </button>
      {open && (
        <div className="absolute right-0 top-7 z-20 w-56 rounded-xl border border-white/10 bg-popover p-1 text-sm shadow-2xl">
          <button type="button" disabled={pending} onClick={() => pick("game", kind, `Got it, fewer ${KIND_LABEL[kind] ?? "posts like this"}.`)} className="block w-full rounded-lg px-3 py-2 text-left hover:bg-white/8">
            Fewer {KIND_LABEL[kind] ?? "posts like this"}
          </button>
          <button type="button" disabled={pending} onClick={() => pick("author", authorId, `You won't see ${authorName}'s posts here.`)} className="block w-full rounded-lg px-3 py-2 text-left hover:bg-white/8">
            Hide posts from {authorName}
          </button>
        </div>
      )}
    </div>
  );
}
