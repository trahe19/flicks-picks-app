"use client";

import { useRef, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { Check, X, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { quickLogAction, seenSuggestionsAction, type Feeling } from "@/app/actions/seen";
import type { SeenSuggestion } from "@/services/taste.service";

const FEELINGS: { key: Feeling; label: string }[] = [
  { key: "loved", label: "Loved it" },
  { key: "liked", label: "Liked it" },
  { key: "ok", label: "It was ok" },
  { key: "disliked", label: "Didn't like it" },
];

type State = "seen" | "skipped";

/**
 * Poster grid of movies you've probably seen. Tap = seen (saved right away), then one
 * tap for how it felt. × = not seen. After every 8 taps the next batch is fetched with
 * everything learned so far, so it keeps getting closer to your taste.
 */
export function QuickLog({ initial }: { initial: SeenSuggestion[] }) {
  const [items, setItems] = useState(initial);
  const [state, setState] = useState<Record<string, State>>({});
  const [feeling, setFeeling] = useState<Record<string, Feeling>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, startLoading] = useTransition();
  const taps = useRef(0);
  const handled = useRef<Set<string>>(new Set());

  const logged = Object.values(state).filter((s) => s === "seen").length;

  function more() {
    startLoading(async () => {
      const r = await seenSuggestionsAction([...handled.current, ...items.map((i) => i.movieId)]);
      if (r.error) return setError(r.error);
      // Drop the ones already answered from view, append the fresh batch.
      setItems((cur) => [...cur.filter((i) => !handled.current.has(i.movieId)), ...r.items.filter((n) => !cur.some((c) => c.movieId === n.movieId))]);
    });
  }

  function counted() {
    taps.current += 1;
    if (taps.current % 8 === 0) more();
  }

  function markSeen(id: string) {
    const was = state[id];
    setError(null);
    if (was === "seen") {
      setState((s) => ({ ...s, [id]: undefined as unknown as State }));
      setOpen(null);
      void quickLogAction({ movieId: id, unseen: true });
      return;
    }
    setState((s) => ({ ...s, [id]: "seen" }));
    setOpen(id);
    handled.current.add(id);
    counted();
    void quickLogAction({ movieId: id }).then((r) => r.error && setError(r.error));
  }

  function rate(id: string, f: Feeling) {
    setFeeling((x) => ({ ...x, [id]: f }));
    setOpen(null);
    void quickLogAction({ movieId: id, feeling: f }).then((r) => r.error && setError(r.error));
  }

  function skip(id: string) {
    setState((s) => ({ ...s, [id]: "skipped" }));
    handled.current.add(id);
    counted();
  }

  const visible = items.filter((i) => state[i.movieId] !== "skipped");

  return (
    <div className="space-y-4">
      <div className="sticky top-14 z-10 -mx-4 flex items-center justify-between gap-3 border-b border-white/8 bg-background/90 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6">
        <p className="text-sm">
          <span className="font-semibold tabular-nums">{logged}</span> logged
          {logged >= 5 && (
            <Link href="/top" className="ml-3 text-primary hover:underline">
              See your picks
            </Link>
          )}
        </p>
        <button type="button" onClick={more} disabled={loading} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground disabled:opacity-50">
          <RefreshCw className={cn("size-4", loading && "animate-spin")} /> More
        </button>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {visible.map((m) => {
          const seen = state[m.movieId] === "seen";
          return (
            <li key={m.movieId} className="relative">
              <button
                type="button"
                onClick={() => markSeen(m.movieId)}
                aria-pressed={seen}
                aria-label={`${seen ? "Unmark" : "Mark"} ${m.title} as seen`}
                className={cn("group relative block aspect-[2/3] w-full overflow-hidden rounded-xl bg-white/5 ring-2 transition", seen ? "ring-primary" : "ring-transparent hover:ring-white/30")}
              >
                {m.poster ? (
                  <Image src={m.poster} alt="" fill sizes="(max-width: 640px) 33vw, 16vw" className={cn("object-cover transition", seen && "opacity-60")} unoptimized />
                ) : (
                  <span className="flex size-full items-center justify-center p-2 text-center text-xs">{m.title}</span>
                )}
                {seen && (
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="rounded-full bg-primary p-2 text-primary-foreground">
                      <Check className="size-5" />
                    </span>
                  </span>
                )}
              </button>
              {!seen && (
                <button
                  type="button"
                  onClick={() => skip(m.movieId)}
                  aria-label={`Haven't seen ${m.title}`}
                  className="absolute right-1.5 top-1.5 rounded-full bg-black/70 p-1 text-white/80 hover:text-white"
                >
                  <X className="size-3.5" />
                </button>
              )}
              <p className="mt-1 truncate text-xs font-medium">{m.title}</p>
              <p className="truncate text-[11px] text-muted-foreground">
                {m.year ?? ""} · {feeling[m.movieId] ? FEELINGS.find((f) => f.key === feeling[m.movieId])?.label : m.why}
              </p>
              {open === m.movieId && (
                <div className="absolute inset-x-0 top-1/4 z-20 mx-1 space-y-1 rounded-xl bg-popover p-1.5 shadow-2xl ring-1 ring-white/10">
                  {FEELINGS.map((f) => (
                    <button key={f.key} type="button" onClick={() => rate(m.movieId, f.key)} className="block w-full rounded-lg px-2 py-1.5 text-left text-xs hover:bg-white/8">
                      {f.label}
                    </button>
                  ))}
                  <button type="button" onClick={() => setOpen(null)} className="block w-full rounded-lg px-2 py-1 text-left text-[11px] text-muted-foreground hover:bg-white/8">
                    Skip rating
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {!visible.length && !loading && (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          That&apos;s everything for now. Tap More for another batch.
        </p>
      )}
      <div className="flex justify-center">
        <button type="button" onClick={more} disabled={loading} className="rounded-full border px-5 py-2 text-sm hover:border-primary/60 disabled:opacity-50">
          {loading ? "Finding more…" : "Show me more"}
        </button>
      </div>
    </div>
  );
}
