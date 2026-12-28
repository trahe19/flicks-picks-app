"use client";

import { useEffect, useRef, useState } from "react";
import { segThumb } from "@/components/studio/thumb";
import type { EditSegment } from "@/services/studio.service";
import { cn } from "@/lib/utils";

/** Wall-clock milliseconds (only read in event handlers). */
const now = () => performance.now();
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/**
 * A filmstrip of the whole edit under the stage. Press anywhere and drag: a card above your
 * finger shows the clip you're on and where in it, and the stage follows along. Let go to land
 * there exactly.
 */
export function StageScrubber({ segments, total, time, onSeek }: { segments: EditSegment[]; total: number; time: number; onSeek: (t: number) => void }) {
  const bar = useRef<HTMLDivElement | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const last = useRef(0);
  const pending = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const lens = segments.map((s) => (s.end - s.start) / s.speed);
  const starts = lens.reduce<number[]>((a, l, i) => [...a, i === 0 ? 0 : a[i - 1] + lens[i - 1]], []);
  const span = Math.max(total, 0.1);
  const segAt = (t: number) => {
    for (let i = segments.length - 1; i >= 0; i--) if (t >= starts[i]) return i;
    return 0;
  };

  const tAt = (clientX: number) => {
    const r = bar.current!.getBoundingClientRect();
    return Math.max(0, Math.min(total, ((clientX - r.left) / r.width) * total));
  };

  // Move the stage while dragging, a few times a second (each move asks the player for a frame).
  const live = (t: number) => {
    pending.current = t;
    const wait = 140 - (now() - last.current);
    if (wait <= 0) {
      last.current = now();
      onSeek(t);
      pending.current = null;
    } else if (!timer.current) {
      timer.current = setTimeout(() => {
        timer.current = null;
        if (pending.current !== null) live(pending.current);
      }, wait);
    }
  };

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const end = (t: number) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    pending.current = null;
    setDrag(null);
    onSeek(t);
  };

  if (!segments.length) return null;
  const shown = drag ?? time;
  const i = segAt(shown);
  const s = segments[i];
  const inClip = s ? s.start + (shown - starts[i]) * s.speed : 0;
  const pct = (shown / span) * 100;

  return (
    <div className="relative select-none pt-1">
      {drag !== null && s && (
        <div
          className="pointer-events-none absolute bottom-full z-30 mb-2 w-40 -translate-x-1/2 overflow-hidden rounded-xl bg-black shadow-2xl ring-1 ring-white/20"
          style={{ left: `clamp(80px, ${pct}%, calc(100% - 80px))` }}
        >
          {s.kind === "upload" && s.url ? (
            <FramePeek url={s.url} at={inClip} poster={segThumb(s)} />
          ) : (
            <div className="aspect-video bg-cover bg-center" style={{ backgroundImage: `url(${segThumb(s)})` }} />
          )}
          <div className="px-2 py-1.5">
            <p className="truncate text-[11px] font-semibold text-white">{s.movie_title}</p>
            <p className="text-[10px] tabular-nums text-white/60">
              Clip {i + 1} · {mmss(inClip)} in · edit {mmss(shown)}
            </p>
          </div>
        </div>
      )}
      <div
        ref={bar}
        role="slider"
        tabIndex={0}
        aria-label="Move through the edit"
        aria-valuemin={0}
        aria-valuemax={Math.round(total)}
        aria-valuenow={Math.round(shown)}
        aria-valuetext={`${mmss(shown)} of ${mmss(total)}`}
        className="relative h-11 cursor-pointer touch-none overflow-hidden rounded-lg ring-1 ring-white/10 focus-visible:ring-primary"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const t = tAt(e.clientX);
          setDrag(t);
          live(t);
        }}
        onPointerMove={(e) => {
          if (drag === null) return;
          const t = tAt(e.clientX);
          setDrag(t);
          live(t);
        }}
        onPointerUp={(e) => drag !== null && end(tAt(e.clientX))}
        onPointerCancel={() => drag !== null && end(drag)}
        onKeyDown={(e) => {
          const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (!d) return;
          e.preventDefault();
          e.stopPropagation();
          onSeek(Math.max(0, Math.min(total, time + d * (e.shiftKey ? 5 : 1))));
        }}
      >
        <div className="absolute inset-0 flex">
          {segments.map((x, k) => (
            <div
              key={`${x.key}-${k}-${x.start}`}
              className={cn("h-full border-r border-black/60 bg-cover bg-center", k === i ? "opacity-100" : "opacity-60")}
              style={{ width: `${(lens[k] / span) * 100}%`, backgroundImage: `url(${segThumb(x)})` }}
            />
          ))}
        </div>
        <div className="absolute inset-y-0 left-0 bg-black/35" style={{ width: `${pct}%` }} />
        <div className="absolute inset-y-0 z-10 w-1 -translate-x-1/2 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)]" style={{ left: `${pct}%` }}>
          <span className={cn("absolute left-1/2 top-1/2 block -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-lg transition-[width,height]", drag !== null ? "size-5" : "size-3.5")} />
        </div>
      </div>
    </div>
  );
}

/** Your own clip's exact frame under your finger (a muted copy that seeks as you drag). */
function FramePeek({ url, at, poster }: { url: string; at: number; poster: string }) {
  const v = useRef<HTMLVideoElement | null>(null);
  const busy = useRef(false);
  const want = useRef(at);
  useEffect(() => {
    want.current = at;
    const el = v.current;
    if (!el || busy.current || el.readyState < 1) return;
    busy.current = true;
    el.currentTime = at;
  }, [at]);
  return (
    <video
      ref={v}
      src={url}
      poster={poster}
      muted
      playsInline
      preload="auto"
      className="aspect-video w-full bg-black object-cover"
      onLoadedMetadata={(e) => {
        busy.current = true;
        e.currentTarget.currentTime = want.current;
      }}
      onSeeked={(e) => {
        busy.current = false;
        // Catch up to where your finger is now.
        if (Math.abs(e.currentTarget.currentTime - want.current) > 0.05) {
          busy.current = true;
          e.currentTarget.currentTime = want.current;
        }
      }}
    />
  );
}
