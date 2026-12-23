"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Eye } from "lucide-react";
import { watchedAction } from "@/app/actions/library";
import type { Recommendation } from "@/services/recommend.service";

/** The "For you" posters. "Seen it" marks the movie watched and drops it from your picks. */
export function ForYouList({ picks }: { picks: Recommendation[] }) {
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  const [, start] = useTransition();
  const shown = picks.filter((p) => !hidden.has(p.tmdbId));

  const seen = (p: Recommendation) => {
    setHidden((h) => new Set(h).add(p.tmdbId));
    start(async () => {
      const r = await watchedAction(p.movieId ? { movieId: p.movieId, on: true } : { tmdbId: p.tmdbId, on: true });
      if (r.error) setHidden((h) => { const n = new Set(h); n.delete(p.tmdbId); return n; });
    });
  };

  if (!shown.length) return <p className="text-sm text-muted-foreground">You&apos;ve seen them all. Fresh picks show up as you rate more.</p>;

  return (
    <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
      {shown.map((p) => (
        <li key={p.tmdbId} className="group relative w-32 shrink-0 snap-start sm:w-36">
          <Link href={p.movieId ? `/movies/${p.movieId}` : `/movies/tmdb/${p.tmdbId}`} className="block">
            <span className="block aspect-[2/3] overflow-hidden rounded-lg bg-white/5 ring-1 ring-white/10 transition group-hover:ring-2 group-hover:ring-primary">
              {p.poster && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.poster} alt={p.title} loading="lazy" className="size-full object-cover" />
              )}
            </span>
            <span className="mt-1.5 block truncate text-sm font-medium">{p.title}</span>
            <span className="block truncate text-[11px] text-muted-foreground">
              {p.because ? `Because you liked ${p.because}` : [p.year, ...p.genres].filter(Boolean).join(" · ")}
            </span>
          </Link>
          <button
            type="button"
            onClick={() => seen(p)}
            className="absolute right-1.5 top-1.5 flex items-center gap-1 rounded-full bg-black/75 px-2 py-1 text-[11px] font-medium text-white backdrop-blur transition hover:bg-primary hover:text-primary-foreground"
            aria-label={`Mark ${p.title} as watched`}
          >
            <Eye className="size-3" /> Seen it
          </button>
        </li>
      ))}
    </ul>
  );
}
