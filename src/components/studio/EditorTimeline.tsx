"use client";

import { segThumb } from "@/components/studio/thumb";
import { useEffect, useRef, useState } from "react";
import { Mic, Music2, Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import type { EditSegment } from "@/services/studio.service";

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/**
 * A CapCut-style timeline: clips as blocks sized by how long they play, a playhead you can drag
 * (or tap anywhere to jump), lanes for the song and the voiceover, drag a clip to reorder, and
 * zoom in or out.
 */
export function EditorTimeline({
  segments,
  total,
  time,
  selected,
  picked = [],
  multiMode = false,
  onTogglePick,
  selectedSound = null,
  musicLabel,
  voiceLength,
  layers = [],
  beats = [],
  onSeek,
  onSelect,
  onMove,
  onEditSound,
}: {
  segments: EditSegment[];
  total: number;
  time: number;
  selected: number | null;
  /** Every picked clip (several when picking more than one). */
  picked?: number[];
  /** Tapping a clip adds it to (or takes it out of) the picks. */
  multiMode?: boolean;
  onTogglePick?: (i: number) => void;
  /** The song or sound layer picked for editing (tap again to let go). */
  selectedSound?: "music" | number | null;
  musicLabel: string | null;
  voiceLength: number | null;
  /** Extra sound layers, drawn on their own lane. */
  layers?: Array<{ label: string; at: number; length: number }>;
  /** The song's beats on the edit's timeline (seconds), drawn as ticks. */
  beats?: number[];
  onSeek: (t: number) => void;
  /** Tap the song or a sound layer to edit it. */
  onEditSound?: (which: "music" | number) => void;
  onSelect: (i: number | null) => void;
  onMove: (from: number, to: number) => void;
}) {
  const scroller = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(600);
  const [zoom, setZoom] = useState(1);
  const [scrubbing, setScrubbing] = useState(false);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const span = Math.max(total, 5);
  const pxs = Math.max(8, ((width - 24) / span) * zoom); // pixels per second
  const inner = span * pxs + 24;

  const tAt = (clientX: number) => {
    const el = scroller.current!;
    const r = el.getBoundingClientRect();
    return Math.max(0, Math.min(total, (clientX - r.left + el.scrollLeft - 12) / pxs));
  };

  useEffect(() => {
    if (!scrubbing) return;
    const move = (e: PointerEvent) => onSeek(tAt(e.clientX));
    const up = () => setScrubbing(false);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up, { once: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tAt reads current layout
  }, [scrubbing, pxs, total]);

  // Keep the playhead in view while playing.
  useEffect(() => {
    const el = scroller.current;
    if (!el || scrubbing) return;
    const x = 12 + time * pxs;
    if (x < el.scrollLeft + 20 || x > el.scrollLeft + el.clientWidth - 40) el.scrollLeft = Math.max(0, x - el.clientWidth / 3);
  }, [time, pxs, scrubbing]);

  // Ruler ticks: every 1, 5, 10 or 30 seconds depending on zoom.
  const step = pxs > 60 ? 1 : pxs > 20 ? 5 : pxs > 8 ? 10 : 30;
  const ticks = Array.from({ length: Math.floor(span / step) + 1 }, (_, i) => i * step);

  // Something picked: everything else steps back so it stands out.
  const picking = selected !== null || selectedSound !== null;
  const isPicked = (i: number) => picked.includes(i) || selected === i;
  const starts = segments.reduce<number[]>((acc, s, i) => [...acc, i === 0 ? 0 : acc[i - 1] + (segments[i - 1].end - segments[i - 1].start) / segments[i - 1].speed], []);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="tabular-nums">
          <span className="font-semibold text-foreground">{mmss(time)}</span> / {mmss(total)}
        </span>
        <span className="flex items-center gap-1">
          <button onClick={() => setZoom((z) => Math.max(1, z / 1.6))} aria-label="Zoom out" className="rounded p-1 hover:bg-accent disabled:opacity-30" disabled={zoom <= 1}>
            <Minus className="size-3.5" />
          </button>
          <span className="w-8 text-center">{zoom.toFixed(zoom < 2 ? 1 : 0)}x</span>
          <button onClick={() => setZoom((z) => Math.min(12, z * 1.6))} aria-label="Zoom in" className="rounded p-1 hover:bg-accent">
            <Plus className="size-3.5" />
          </button>
        </span>
      </div>
      <div ref={scroller} data-no-pull className="relative overflow-x-auto rounded-xl bg-neutral-950 ring-1 ring-white/10">
        <div
          className="relative select-none"
          style={{ width: inner }}
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest("[data-clip]")) return;
            onSelect(null);
            onSeek(tAt(e.clientX));
            setScrubbing(true);
          }}
        >
          {/* Ruler */}
          <div className="relative h-6 border-b border-white/10">
            {ticks.map((t) => (
              <span key={t} className="absolute top-0 h-full border-l border-white/15 pl-1 text-[9px] tabular-nums text-white/40" style={{ left: 12 + t * pxs }}>
                {mmss(t)}
              </span>
            ))}
          </div>
          {/* Video lane */}
          <div className="relative h-16 py-1.5">
            {segments.map((s, i) => {
              const len = (s.end - s.start) / s.speed;
              const left = 12 + starts[i] * pxs;
              return (
                <button
                  key={`${s.key}-${i}-${s.start}`}
                  data-clip
                  draggable
                  onDragStart={(e) => {
                    setDragFrom(i);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(i);
                  }}
                  onDragEnd={() => {
                    setDragFrom(null);
                    setDragOver(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragFrom !== null && dragFrom !== i) onMove(dragFrom, i);
                    setDragFrom(null);
                    setDragOver(null);
                  }}
                  onClick={(e) => {
                    // Shift / ⌘ / Ctrl-click, or Select mode: add or take out this clip.
                    if (onTogglePick && (multiMode || e.shiftKey || e.metaKey || e.ctrlKey)) return onTogglePick(i);
                    // Tap a clip to pick it, tap it again to let go.
                    if (selected === i && picked.length <= 1) return onSelect(null);
                    onSelect(i);
                    onSeek(Math.min(total, tAt(e.clientX)));
                  }}
                  className={cn(
                    "absolute top-1.5 h-[52px] overflow-hidden rounded-md border-2 bg-cover bg-center text-left transition-[box-shadow,opacity]",
                    isPicked(i) ? "z-[1] border-primary shadow-[0_0_0_2px_rgba(0,0,0,0.6)]" : "border-white/20 hover:border-white/50",
                    picking && !isPicked(i) && "opacity-40 hover:opacity-80",
                    dragOver === i && dragFrom !== i && "ring-2 ring-sky-400",
                    dragFrom === i && "opacity-50",
                  )}
                  style={{ left, width: Math.max(14, len * pxs - 2), backgroundImage: `url(${segThumb(s)})` }}
                  title={`${s.movie_title} · ${len.toFixed(1)}s${s.speed !== 1 ? ` · ${s.speed}x` : ""}`}
                >
                  {(multiMode || picked.length > 1) && (
                    <span className={cn("absolute right-1 top-1 flex size-4 items-center justify-center rounded-sm border text-[10px] font-black", isPicked(i) ? "border-primary bg-primary text-primary-foreground" : "border-white/70 bg-black/50")}>
                      {isPicked(i) ? "✓" : ""}
                    </span>
                  )}
                  {s.fx && Object.keys(s.fx).length > 0 && <span className="absolute left-1 top-1 rounded bg-black/70 px-1 text-[9px] font-bold text-primary">FX</span>}
                  <span className="absolute inset-x-0 bottom-0 truncate bg-black/70 px-1 text-[10px] font-medium text-white">
                    {s.speed !== 1 && <b className="text-primary">{s.speed}x </b>}
                    {s.movie_title}
                  </span>
                </button>
              );
            })}
          </div>
          {/* Music lane */}
          <div className="relative h-7 border-t border-white/5">
            {musicLabel ? (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onEditSound?.("music");
                }}
                title={selectedSound === "music" ? "Done editing the song" : "Edit the song"}
                aria-pressed={selectedSound === "music"}
                className={cn(
                  "absolute inset-y-1 flex items-center gap-1 overflow-hidden rounded bg-emerald-500/25 px-1.5 text-left text-[10px] text-emerald-200 ring-1 ring-emerald-400/30 transition hover:bg-emerald-500/40 hover:ring-emerald-300",
                  selectedSound === "music" && "bg-emerald-500/50 ring-2 ring-emerald-300",
                  picking && selectedSound !== "music" && "opacity-40",
                )}
                style={{ left: 12, width: Math.max(20, total * pxs) }}
              >
                <Music2 className="size-3 shrink-0" /> <span className="truncate">{musicLabel}</span>
              </button>
            ) : null}
            {musicLabel && beats.length > 0 && (
              <span aria-hidden className="pointer-events-none absolute inset-y-0" style={{ left: 12, width: total * pxs }}>
                {beats.map((b, k) => (
                  <span key={k} className={cn("absolute bottom-0 w-px", k % 4 === 0 ? "h-full bg-emerald-200/70" : "h-2.5 bg-emerald-200/40")} style={{ left: b * pxs }} />
                ))}
              </span>
            )}
            {!musicLabel && <span className="absolute left-3 top-1.5 text-[10px] text-white/30">♪ Add a song on the right</span>}
          </div>
          {/* Sound layers lane */}
          {layers.length > 0 && (
            <div className="relative h-7 border-t border-white/5">
              {layers.map((l, k) => (
                <button
                  key={k}
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditSound?.(k);
                  }}
                  title={selectedSound === k ? "Done editing this sound" : "Edit this sound"}
                  aria-pressed={selectedSound === k}
                  className={cn(
                    "absolute inset-y-1 flex items-center overflow-hidden rounded bg-sky-500/25 px-1.5 text-left text-[10px] text-sky-200 ring-1 ring-sky-400/30 transition hover:bg-sky-500/40",
                    selectedSound === k && "bg-sky-500/50 ring-2 ring-sky-300",
                    picking && selectedSound !== k && "opacity-40",
                  )}
                  style={{ left: 12 + l.at * pxs, width: Math.max(16, Math.min(l.length, Math.max(0, total - l.at)) * pxs) }}
                >
                  <span className="truncate">{l.label}</span>
                </button>
              ))}
            </div>
          )}
          {/* Voice lane */}
          <div className="relative h-7 border-t border-white/5">
            {voiceLength ? (
              <div className="absolute inset-y-1 flex items-center gap-1 overflow-hidden rounded bg-fuchsia-500/25 px-1.5 text-[10px] text-fuchsia-200 ring-1 ring-fuchsia-400/30" style={{ left: 12, width: Math.max(20, Math.min(voiceLength, Math.max(total, voiceLength)) * pxs) }}>
                <Mic className="size-3 shrink-0" /> <span className="truncate">Voiceover</span>
              </div>
            ) : (
              <span className="absolute left-3 top-1.5 text-[10px] text-white/30">🎙 Record or upload a voiceover</span>
            )}
          </div>
          {/* Playhead */}
          <div className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-white shadow-[0_0_6px_rgba(255,255,255,0.7)]" style={{ left: 12 + time * pxs }}>
            <span className="absolute -left-[5px] -top-0.5 size-3 rounded-full bg-white" />
          </div>
        </div>
      </div>
      <p className="text-[11px] text-muted-foreground">Tap a clip or sound to pick it, tap it again (or an empty spot) to let go. Shift-click, ⌘A or Select to pick several clips at once. Drag on the timeline to move the playhead, drag a clip onto another to reorder. Keys: Space play, S split, D duplicate, Delete remove, ← → nudge.</p>
    </div>
  );
}
