"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import { Check, ImageIcon } from "lucide-react";
import { getStillsAction } from "@/app/actions/ratings";
import { cn } from "@/lib/utils";

/**
 * Pick the still that shows with your post: the movie's most popular stills, or for a performance,
 * stills of that person in that movie. Loads when you open it; tap one again to clear it.
 */
export function StillPicker({ movieId, personId, value, onChange }: { movieId: string; personId?: string | null; value: string | null; onChange: (url: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const [stills, setStills] = useState<string[] | null>(null);

  useEffect(() => {
    if (!open || stills) return;
    let live = true;
    getStillsAction(movieId, personId).then((s) => live && setStills(s));
    return () => {
      live = false;
    };
  }, [open, stills, movieId, personId]);

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
        <ImageIcon className="size-3.5" /> {value ? "Change the still" : personId ? "Add a still of them in it" : "Add a still from the movie"}
      </button>
    );

  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-muted-foreground">{personId ? "Stills of them in the movie" : "Stills from the movie"}</p>
      {stills === null ? (
        <div className="flex gap-2 overflow-hidden">
          {[0, 1, 2].map((i) => <div key={i} className="aspect-video w-40 shrink-0 animate-pulse rounded-md bg-white/5" />)}
        </div>
      ) : stills.length === 0 ? (
        <p className="text-xs text-muted-foreground">No stills found for this one.</p>
      ) : (
        <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
          {stills.map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => onChange(value === src ? null : src)}
              aria-pressed={value === src}
              className={cn("relative aspect-video w-40 shrink-0 snap-start overflow-hidden rounded-md ring-2 transition", value === src ? "ring-primary" : "ring-transparent hover:ring-white/30")}
            >
              <img src={src.replace("/w780/", "/w300/")} alt="" className="size-full object-cover" loading="lazy" />
              {value === src && (
                <span className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Check className="size-3" />
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
