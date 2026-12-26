"use client";

import { useEffect, useState } from "react";
import { Check, Search, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { searchStudioMoviesAction, studioStillsAction } from "@/app/actions/recast";
import type { EditSegment, StudioMovie, StudioStill } from "@/services/studio.service";

const LENGTHS = [0.8, 1.5, 2.5];

/**
 * Stills: a movie's official stills and posters as shots. Pick a movie, tap shots to add them (or
 * add a handful at once), and give them motion and beat cuts in the editor. Instant: these post as
 * one video that plays right away.
 */
export function StillsPicker({ onAdd }: { onAdd: (s: EditSegment) => void }) {
  const [q, setQ] = useState("");
  const [movies, setMovies] = useState<StudioMovie[]>([]);
  const [movie, setMovie] = useState<StudioMovie | null>(null);
  const [stills, setStills] = useState<StudioStill[] | null>(null);
  const [len, setLen] = useState(1.5);
  const [added, setAdded] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => searchStudioMoviesAction(q).then(setMovies), 300);
    return () => clearTimeout(t);
  }, [q]);

  const pick = (m: StudioMovie) => {
    setMovie(m);
    setMovies([]);
    setQ("");
    setStills(null);
    setAdded(new Set());
    void studioStillsAction(m.tmdb_id).then(setStills);
  };

  const add = (x: StudioStill) => {
    if (!movie) return;
    onAdd({ tmdb_id: movie.tmdb_id, movie_title: movie.title, key: `img:${x.url.split("/").pop()}`, kind: "image", url: x.url, thumb: x.thumb, start: 0, end: len, speed: 1, fx: { zoom: "in" } });
    setAdded((s) => new Set(s).add(x.url));
  };

  return (
    <div className="space-y-3">
      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Zap className="size-3.5 text-primary" /> Official stills and posters. Edits made of stills and your own clips post as one video that plays instantly.
      </p>
      <label className="relative block">
        <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={movie ? `Search another movie (now: ${movie.title})` : "Search a movie"} className="h-9 w-full rounded-md border bg-background pl-8 pr-3 text-sm" />
      </label>
      {movies.length > 0 && (
        <ul className="max-h-60 space-y-1 overflow-y-auto">
          {movies.map((m) => (
            <li key={m.tmdb_id}>
              <button onClick={() => pick(m)} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-white/5">
                {m.poster ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.poster} alt="" className="h-9 w-6 rounded object-cover" />
                ) : (
                  <span className="h-9 w-6 rounded bg-muted" />
                )}
                <span className="min-w-0 flex-1 truncate">{m.title}</span>
                {m.year && <span className="text-xs text-muted-foreground">{m.year}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {movie && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-muted-foreground">Each shot</span>
            {LENGTHS.map((l) => (
              <button key={l} onClick={() => setLen(l)} className={cn("rounded-full border px-2.5 py-1 font-semibold", len === l ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary/60")}>
                {l}s
              </button>
            ))}
            {stills && stills.length > 0 && (
              <button
                onClick={() => stills.filter((x) => x.kind === "still" && !added.has(x.url)).slice(0, 8).forEach(add)}
                className="ml-auto rounded-full border px-2.5 py-1 font-semibold hover:border-primary/60"
              >
                Add 8 best
              </button>
            )}
          </div>
          {stills === null ? (
            <div className="grid grid-cols-3 gap-1.5">
              {Array.from({ length: 9 }, (_, i) => (
                <span key={i} className="aspect-video animate-pulse rounded-md bg-muted" />
              ))}
            </div>
          ) : stills.length === 0 ? (
            <p className="text-sm text-muted-foreground">No stills for this one yet. Try another movie.</p>
          ) : (
            <div className="grid max-h-96 grid-cols-3 gap-1.5 overflow-y-auto pr-1">
              {stills.map((x) => (
                <button
                  key={x.url}
                  onClick={() => add(x)}
                  className={cn("relative overflow-hidden rounded-md ring-1 ring-white/10 transition hover:ring-primary", x.kind === "poster" ? "aspect-[2/3]" : "aspect-video")}
                  title="Add this shot"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={x.thumb} alt="" loading="lazy" className="size-full object-cover" />
                  {added.has(x.url) && (
                    <span className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="size-3.5" />
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
