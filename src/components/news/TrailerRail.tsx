"use client";

import { useState } from "react";
import Link from "next/link";
import { Play, X } from "lucide-react";
import type { TrailerCard } from "@/services/trailers.service";

/**
 * Horizontal rail of trailers for the most anticipated upcoming movies.
 * Thumbnails only until clicked, so the page doesn't load 8 YouTube players.
 */
export function TrailerRail({ trailers }: { trailers: TrailerCard[] }) {
  const [playing, setPlaying] = useState<TrailerCard | null>(null);
  if (trailers.length === 0) return null;

  return (
    <section aria-label="Trailers and clips">
      <div className="mb-4 flex items-end justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: "var(--neon-magenta)" }}>Trailers & clips</p>
          <h2 className="text-xl font-bold">Scout the draft pool</h2>
        </div>
      </div>

      {playing && (
        <div className="relative mb-5 overflow-hidden rounded-xl border border-white/10 bg-black">
          <div className="relative aspect-video">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${playing.youtubeId}?autoplay=1&rel=0`}
              title={`${playing.title} trailer`}
              className="absolute inset-0 size-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
          <div className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
            <span className="font-semibold">{playing.title}</span>
            <div className="flex items-center gap-3">
              <Link href={`/movies/${playing.movieId}`} className="text-xs text-[var(--neon-cyan)] hover:underline">Movie page →</Link>
              <button onClick={() => setPlaying(null)} aria-label="Close trailer" className="text-muted-foreground hover:text-foreground">
                <X className="size-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2">
        {trailers.map((t) => (
          <button key={t.movieId} onClick={() => setPlaying(t)}
            className="group relative w-64 shrink-0 snap-start overflow-hidden rounded-xl border border-white/10 text-left">
            <div className="relative aspect-video bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`https://i.ytimg.com/vi/${t.youtubeId}/hqdefault.jpg`} alt="" loading="lazy"
                className="size-full object-cover opacity-80 transition-opacity group-hover:opacity-100" />
              <span className="absolute inset-0 m-auto flex size-12 items-center justify-center rounded-full bg-black/60 backdrop-blur-sm transition-transform group-hover:scale-110">
                <Play className="size-5 fill-white text-white" />
              </span>
              <span className="absolute left-2 top-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-[var(--neon-cyan)]">#{t.rank}</span>
            </div>
            <div className="px-3 py-2">
              <p className="truncate text-sm font-semibold">{t.title}</p>
              {t.releaseDate && (
                <p className="text-[11px] text-muted-foreground">
                  {new Date(`${t.releaseDate}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                </p>
              )}
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
