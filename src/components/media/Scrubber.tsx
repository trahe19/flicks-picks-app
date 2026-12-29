"use client";

import { useRef, useState } from "react";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/**
 * The bar along the bottom of a player: shows how far in you are, and you can tap or drag it to
 * move forward or back. The jump happens when you let go (dragging only moves the marker), so a
 * YouTube edit doesn't reload at every step. Works in the sideways phone full screen too.
 */
export function Scrubber({ progress, total, onSeek }: { progress: number; total: number; onSeek: (fraction: number) => void }) {
  const bar = useRef<HTMLDivElement | null>(null);
  const [drag, setDrag] = useState<number | null>(null);

  const at = (e: React.PointerEvent) => {
    const r = bar.current!.getBoundingClientRect();
    // Turned sideways (phone full screen): the bar runs down the screen.
    const f = r.height > r.width ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width;
    return Math.min(1, Math.max(0, f));
  };
  const shown = drag ?? Math.min(1, Math.max(0, progress));

  return (
    <div
      ref={bar}
      role="slider"
      aria-label="Seek"
      aria-valuemin={0}
      aria-valuemax={Math.round(total)}
      aria-valuenow={Math.round(shown * total)}
      tabIndex={0}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag(at(e));
      }}
      onPointerMove={(e) => drag !== null && setDrag(at(e))}
      onPointerUp={(e) => {
        if (drag === null) return;
        onSeek(at(e));
        setDrag(null);
      }}
      onPointerCancel={() => setDrag(null)}
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        e.stopPropagation();
        onSeek(Math.min(1, Math.max(0, progress + ((e.key === "ArrowRight" ? 5 : -5) / (total || 1)))));
      }}
      className="group absolute inset-x-0 bottom-0 z-20 flex h-5 cursor-pointer touch-none items-end"
    >
      <div className={`relative w-full bg-white/15 transition-all ${drag !== null ? "h-1.5" : "h-1 group-hover:h-1.5"}`}>
        <div className="h-full bg-primary" style={{ width: `${shown * 100}%` }} />
        <span
          className={`absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary shadow transition-opacity ${drag !== null ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
          style={{ left: `${shown * 100}%` }}
        />
      </div>
      {drag !== null && (
        <span className="pointer-events-none absolute bottom-4 -translate-x-1/2 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white" style={{ left: `${shown * 100}%` }}>
          {clock(shown * total)} / {clock(total)}
        </span>
      )}
    </div>
  );
}
