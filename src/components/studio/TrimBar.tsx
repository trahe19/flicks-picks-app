"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Drag the two handles to choose where a clip starts and ends (or drag the highlighted middle to
 * move the whole window). While dragging, the video jumps to that spot so you can see the frame.
 */
export function TrimBar({
  duration,
  start,
  end,
  playhead,
  maxLength = 60,
  view,
  onChange,
  onSeek,
}: {
  duration: number;
  start: number;
  end: number;
  playhead: number;
  maxLength?: number;
  /** Show only this part of the video (zoomed in), [from, to] in seconds. */
  view?: [number, number];
  onChange: (start: number, end: number) => void;
  onSeek: (t: number) => void;
}) {
  const track = useRef<HTMLDivElement | null>(null);
  const [drag, setDrag] = useState<null | { kind: "start" | "end" | "move"; grab: number; s0: number; e0: number }>(null);
  const d = Math.max(1, duration);
  const v0 = view ? Math.max(0, Math.min(view[0], d - 0.5)) : 0;
  const v1 = view ? Math.min(d, Math.max(view[1], v0 + 0.5)) : d;
  const pct = (t: number) => `${Math.min(100, Math.max(0, ((t - v0) / (v1 - v0)) * 100))}%`;

  const timeAt = (clientX: number) => {
    const r = track.current!.getBoundingClientRect();
    return Math.min(d, Math.max(0, v0 + ((clientX - r.left) / r.width) * (v1 - v0)));
  };

  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => {
      const t = timeAt(e.clientX);
      if (drag.kind === "start") {
        const s = r1(Math.min(t, end - 0.5, d));
        const clamped = Math.max(s, end - maxLength);
        onChange(clamped, end);
        onSeek(clamped);
      } else if (drag.kind === "end") {
        const en = r1(Math.max(t, start + 0.5));
        const clamped = Math.min(en, start + maxLength, d);
        onChange(start, clamped);
        onSeek(clamped);
      } else {
        const len = drag.e0 - drag.s0;
        const s = r1(Math.min(Math.max(0, drag.s0 + (t - drag.grab)), d - len));
        onChange(s, r1(s + len));
        onSeek(s);
      }
    };
    const up = () => setDrag(null);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up, { once: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handlers read the latest props each render
  }, [drag, start, end, d, maxLength]);

  const handle = (kind: "start" | "end") => (
    <button
      type="button"
      aria-label={kind === "start" ? "Clip start" : "Clip end"}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setDrag({ kind, grab: 0, s0: start, e0: end });
      }}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 1 : 0.1;
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        const dir = e.key === "ArrowLeft" ? -step : step;
        if (kind === "start") onChange(r1(Math.min(Math.max(0, start + dir), end - 0.5)), end);
        else onChange(start, r1(Math.max(Math.min(d, end + dir), start + 0.5)));
      }}
      className="absolute top-1/2 z-10 h-12 w-4 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize touch-none rounded-sm bg-primary shadow-lg outline-none ring-offset-2 ring-offset-background focus-visible:ring-2 focus-visible:ring-primary"
      style={{ left: pct(kind === "start" ? start : end) }}
    >
      <span className="mx-auto block h-5 w-0.5 rounded bg-primary-foreground/70" />
    </button>
  );

  return (
    <div className="space-y-1.5 select-none">
      <div
        ref={track}
        onPointerDown={(e) => onSeek(timeAt(e.clientX))}
        className="relative h-10 cursor-pointer rounded-md bg-white/[0.06] ring-1 ring-white/10"
      >
        {/* selected window */}
        <div
          onPointerDown={(e) => {
            e.stopPropagation();
            setDrag({ kind: "move", grab: timeAt(e.clientX), s0: start, e0: end });
          }}
          className={cn("absolute inset-y-0 cursor-grab touch-none border-y-2 border-primary bg-primary/25", drag?.kind === "move" && "cursor-grabbing")}
          style={{ left: pct(start), width: `calc(${pct(end)} - ${pct(start)})` }}
        />
        {view && (
          <>
            <span className="pointer-events-none absolute left-1 top-0.5 text-[9px] tabular-nums text-white/35">{mmss(v0)}</span>
            <span className="pointer-events-none absolute right-1 top-0.5 text-[9px] tabular-nums text-white/35">{mmss(v1)}</span>
          </>
        )}
        {/* playhead */}
        <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white" style={{ left: pct(playhead) }} />
        {handle("start")}
        {handle("end")}
      </div>
      <div className="flex justify-between text-[11px] tabular-nums text-muted-foreground">
        <span>Start {mmss(start)}</span>
        <span className="font-medium text-foreground">{r1(end - start)}s clip</span>
        <span>End {mmss(end)}</span>
      </div>
    </div>
  );
}
