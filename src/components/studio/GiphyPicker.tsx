"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Search, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { GIPHY_KEY, searchGiphy, type GiphyItem } from "@/utils/giphy";
import { GiphyMark } from "@/components/studio/GiphyMark";
import type { EditSegment } from "@/services/studio.service";

/** How long a GIPHY clip runs (read from the file; short loops are typical). */
function clipLength(url: string): Promise<number> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.muted = true;
    v.preload = "metadata";
    v.src = url;
    const done = () => resolve(Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 2);
    v.onloadedmetadata = done;
    v.onerror = () => resolve(2);
    setTimeout(done, 6000);
  });
}

/**
 * GIPHY: official moving moments from movies (studios' own GIPHY channels), as instant shots.
 * Search a movie, a line or a character; tap to add. Silent, so they sit under your song.
 */
export function GiphyPicker({ onAdd }: { onAdd: (s: EditSegment) => void }) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<GiphyItem[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const reqId = useRef(0);

  useEffect(() => {
    if (!GIPHY_KEY) return;
    const id = ++reqId.current;
    const t = setTimeout(
      () =>
        searchGiphy(q)
          .then((r) => {
            if (id !== reqId.current) return;
            setItems(r.items);
            setMore(r.more);
            setError(null);
          })
          .catch((e) => id === reqId.current && setError(e instanceof Error ? e.message : "GIPHY isn't working right now.")),
      q ? 350 : 0,
    );
    return () => clearTimeout(t);
  }, [q]);

  const loadMore = async () => {
    const r = await searchGiphy(q, items?.length ?? 0).catch(() => null);
    if (r) {
      setItems((x) => [...(x ?? []), ...r.items]);
      setMore(r.more);
    }
  };

  const add = async (g: GiphyItem) => {
    setAdding(g.id);
    const len = await clipLength(g.mp4);
    setAdding(null);
    onAdd({
      tmdb_id: 0,
      movie_title: g.title.slice(0, 60),
      key: `giphy:${g.id}`,
      kind: "giphy",
      url: g.mp4,
      thumb: g.still || undefined,
      credit: g.credit.slice(0, 60),
      start: 0,
      end: Math.round(Math.min(15, Math.max(0.5, len)) * 10) / 10,
      dur: len,
      speed: 1,
    });
    setAdded((s) => new Set(s).add(g.id));
  };

  if (!GIPHY_KEY) {
    return (
      <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
        GIPHY isn&apos;t connected yet. Add a GIPHY API key as <code className="text-xs">NEXT_PUBLIC_GIPHY_API_KEY</code> in Vercel, then redeploy.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Zap className="size-3.5 shrink-0 text-primary" /> Official movie moments, moving and instant. Search a movie, a line or a character.
        </p>
        <span className="shrink-0 rounded bg-black px-1.5 py-1">
          <GiphyMark />
        </span>
      </div>
      <label className="relative block">
        <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search GIPHY (e.g. Gladiator, Dune, &quot;I'll be back&quot;)" className="h-9 w-full rounded-md border bg-background pl-8 pr-3 text-sm" />
      </label>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {items === null ? (
        <div className="grid grid-cols-3 gap-1.5">
          {Array.from({ length: 9 }, (_, i) => (
            <span key={i} className="aspect-video animate-pulse rounded-md bg-muted" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing for that. Try the movie&apos;s name or a famous line.</p>
      ) : (
        <div data-no-pull className="grid max-h-96 grid-cols-3 gap-1.5 overflow-y-auto pr-1">
          {items.map((g) => (
            <button
              key={g.id}
              onClick={() => void add(g)}
              disabled={adding === g.id}
              title={`${g.title} · ${g.credit}`}
              className={cn("relative aspect-video overflow-hidden rounded-md bg-black ring-1 ring-white/10 transition hover:ring-primary disabled:opacity-60")}
            >
              <video src={g.preview} poster={g.still || undefined} muted loop autoPlay playsInline preload="metadata" className="size-full object-cover" />
              <span className="absolute inset-x-0 bottom-0 truncate bg-black/70 px-1 text-left text-[9px] text-white/80">{g.credit}</span>
              {added.has(g.id) && (
                <span className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Check className="size-3.5" />
                </span>
              )}
            </button>
          ))}
          {more && (
            <button onClick={() => void loadMore()} className="col-span-3 rounded-md border py-2 text-xs font-semibold hover:border-primary/60">
              More
            </button>
          )}
        </div>
      )}
    </div>
  );
}
