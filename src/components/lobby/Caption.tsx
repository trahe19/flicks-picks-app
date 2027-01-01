"use client";

import { useState, useTransition } from "react";
import { Pencil } from "lucide-react";
import { setCaptionAction } from "@/app/actions/recast";
import { ownWords } from "@/utils/own-words";
import { REVIEW_MAX } from "@/utils/review-limit";

/**
 * A post's caption. The poster can add or edit it right in the feed (a rating's caption is its
 * review); everyone else just reads it.
 */
export function Caption({ kind, id, initial, mine }: { kind: "rating" | "post"; id: string; initial: string | null; mine: boolean }) {
  const [text, setText] = useState(initial ?? "");
  const [saved, setSaved] = useState(initial ?? "");
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  // A rating's caption is its review: longer, and it can be pasted in from another app.
  const max = kind === "rating" ? REVIEW_MAX : 500;

  if (editing)
    return (
      <div className="mb-2 space-y-1.5">
        <textarea {...(kind === "rating" ? {} : ownWords)}
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, max))}
          rows={kind === "rating" ? 4 : 2}
          placeholder={kind === "rating" ? "Write your review" : "Write a caption"}
          className="w-full rounded-md border bg-background p-2 text-sm"
        />
        <div className="flex items-center gap-2">
          <button
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await setCaptionAction(kind, id, text);
                if (r.error) setError(r.error);
                else {
                  setSaved(text.trim());
                  setEditing(false);
                  setError(null);
                }
              })
            }
            className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground"
          >
            {pending ? "Saving…" : "Save"}
          </button>
          <button onClick={() => { setText(saved); setEditing(false); }} className="text-xs text-muted-foreground hover:text-foreground">Cancel</button>
          <span className="ml-auto text-[10px] text-muted-foreground">{text.length.toLocaleString()}/{max.toLocaleString()}</span>
        </div>
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
    );

  if (!saved)
    return mine ? (
      <button onClick={() => setEditing(true)} className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
        <Pencil className="size-3" /> Add a caption
      </button>
    ) : null;

  return (
    <p className="mb-1 whitespace-pre-line text-sm [overflow-wrap:anywhere]">
      {saved.length > 320 && !open ? saved.slice(0, 300).trimEnd() + "… " : saved}
      {saved.length > 320 && (
        <button onClick={() => setOpen((o) => !o)} className="ml-1 text-xs font-medium text-primary hover:underline">
          {open ? "Less" : "More"}
        </button>
      )}
      {mine && (
        <button onClick={() => setEditing(true)} aria-label="Edit caption" className="ml-1.5 inline-flex align-middle text-muted-foreground hover:text-foreground">
          <Pencil className="size-3" />
        </button>
      )}
    </p>
  );
}
